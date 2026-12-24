/* Tests for js/people-search.js (advanced people search). Run: node tests/people-search.test.js. Made-up people only. */
'use strict';
const PS = require('../js/people-search.js');
let fails = 0;
function check(ok, what) { if (!ok) { fails++; console.log('  ✗ ' + what); } else console.log('  ✓ ' + what); }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const FIELDS = {
  first: { type: 'text', label: 'First name' }, cat: { type: 'choice', label: 'Category' }, teams: { type: 'list', label: 'Serving' },
  age: { type: 'number', label: 'Age' }, added: { type: 'date', label: 'Date added' }, bday: { type: 'anniv', label: 'Birthday' },
  dir: { type: 'yesno', label: 'In the directory' }
};
const TODAY = '2026-10-27';
const R = [
  { id: 'a', values: { first: 'Anna', cat: 'Partner', teams: ['Sound', 'Welcome'], age: 40, added: '2026-10-20 08:00', bday: '1986-11-02', dir: true } },
  { id: 'b', values: { first: 'Ben', cat: 'Attender', teams: [], age: 17, added: '2025-01-05', bday: '10-25', dir: false } },
  { id: 'c', values: { first: 'Carla', cat: 'Partner', teams: ['Welcome'], age: '', added: '', bday: '', dir: false } },
  { id: 'd', values: { first: 'Dumi', cat: 'Visiting Minister', teams: ['Preaching'], age: 62, added: '2026-12-01', bday: '1964-02-29', dir: true } }
];
const run = (filters, match, logic) => { const r = PS.run(R, { filters, match: match || 'all', logic }, FIELDS, TODAY); return r.error || r.ids.join(''); };
const F = (field, op, value, value2, unit) => ({ field, op, value, value2, unit });

console.log('Known as');
{
  const K = [{ id: 'x', values: { first: 'Douglas' }, alts: { first: ['Doug'] } }, { id: 'y', values: { first: 'Dumi' } }];
  const k = (op, v) => { const r = PS.run(K, { filters: [F('first', op, v)], match: 'all' }, FIELDS, TODAY); return r.error || r.ids.join(''); };
  check(k('has', 'douglas') === 'x' && k('has', 'doug') === 'x', 'finds someone by their first name or what they are known as');
  check(k('eq', 'doug') === 'x' && k('starts', 'dou') === 'x', 'equals and starts with also try the known-as name');
  check(k('nhas', 'doug') === 'y' && k('ne', 'doug') === 'y', '"does not" means neither name matches');
}

console.log('Text and choice');
check(run([F('first', 'eq', 'anna')]) === 'a', 'equals ignores capitals');
check(run([F('first', 'has', 'ar')]) === 'c', 'contains');
check(run([F('first', 'starts', 'b')]) === 'b', 'starts with');
check(run([F('first', 'nhas', 'a')]) === 'bd', 'does not contain');
check(run([F('cat', 'eq', 'Partner')]) === 'ac', 'choice is');
check(run([F('cat', 'empty')]) === '', 'choice is empty');
check(PS.run([{ id: 'p1', values: { marital: '' } }, { id: 'p2', values: { marital: 'Married' } }], { filters: [F('marital', 'empty')], match: 'all' }, { marital: { type: 'choice', label: 'Marital status' } }, TODAY).ids.join('') === 'p1', 'choice is empty finds records with empty marital status');
check(run([F('first', 'has', 'ann')]) === 'a' && run([F('first', 'has', 'an n')]) === 'a' && run([F('first', 'has', 'ann x')]) === '', 'contains: every word typed must appear (“an n”), in any order');
check(run([F('cat', 'ne', 'Partner')]) === 'bd', 'choice is not');
check(JSON.stringify(PS.words('"amber glen" pike')) === '["amber glen","pike"]' && JSON.stringify(PS.words('\u201cSt  Johns\u201d')) === '["St Johns"]' && JSON.stringify(PS.words('"open quote')) === '["open quote"]', 'words in quotes stay together (straight or curly quotes, an unfinished quote too)');
check(JSON.stringify(PS.words('dougl;as')) === '["douglas"]' && JSON.stringify(PS.words('doug;las!')) === '["douglas"]', 'characters that never appear in names or contact details are removed without splitting');
check(JSON.stringify(PS.words('user+tag@example.com (082) 555-1234')) === '["user+tag@example.com","082","555-1234"]', 'keeps letters, digits, spaces, hyphens, and @ . + for emails and phones');
check(PS.alts('douglas').includes('doug') && PS.alts('doug').includes('douglas'), 'alts finds short form and full name bidirectionally');
check(run([F('first', 'has', 'dougl;as')]) === '', 'has with typo in first name does not match Anna');
{
  const D = [{ id: 'd1', values: { first: 'Douglas' } }, { id: 'd2', values: { first: 'Doug' } }, { id: 'd3', values: { first: 'William' } }];
  const hasFirst = q => PS.run(D, { filters: [F('first', 'has', q)], match: 'all' }, { first: { type: 'text', label: 'First name' } }, TODAY).ids.join('');
  check(hasFirst('dougl;as') === 'd1d2', 'dougl;as matches both Douglas and Doug');
  check(hasFirst('doug') === 'd1d2', 'doug matches Douglas and Doug');
  check(hasFirst('bill') === 'd3', 'bill matches William via short form');
  check(hasFirst('william') === 'd3', 'william matches William');
}
{
  const ppl = [{ id: 'g', values: { addr: '4 Amber Glen, Howick' } }, { id: 'r', values: { addr: '9 Glen Rd, Amber Valley' } }, { id: 'o', values: { addr: '2 Amberglen' } }];
  const has = q => PS.run(ppl, { filters: [F('addr', 'has', q)], match: 'all' }, { addr: { type: 'text', label: 'Address' } }, TODAY).ids.join('');
  check(has('amber glen') === 'gro' && has('"amber glen"') === 'g' && has('"Amber  Glen" howick') === 'g', 'contains "amber glen" in quotes: only the exact phrase (not Glen Rd, Amber Valley, nor Amberglen)');
  const eq = q => PS.run(ppl, { filters: [F('addr', 'eq', q)], match: 'all' }, { addr: { type: 'text', label: 'Address' } }, TODAY).ids.join('');
  check(eq('"2 Amberglen"') === 'o', 'equals with quotes round the value: the value itself');
}

console.log('Lists, numbers, yes/no');
check(run([F('teams', 'inc', 'welcome')]) === 'ac', 'list includes');
check(run([F('teams', 'ninc', 'Welcome')]) === 'bd', 'list does not include');
check(run([F('teams', 'empty')]) === 'b', 'list is empty');
check(run([F('age', 'gt', '18')]) === 'ad', 'more than (unknown age left out)');
check(run([F('age', 'lt', '18')]) === 'b', 'less than');
check(run([F('age', 'between', '65', '30')]) === 'ad', 'between, either way round');
check(run([F('age', 'ne', '40')]) === 'bcd', 'does not equal includes unknown');
check(run([F('age', 'empty')]) === 'c', 'number is empty');
check(run([F('dir', 'yes')]) === 'ad' && run([F('dir', 'no')]) === 'bc', 'yes / no');

console.log('Dates');
check(run([F('added', 'eq', '2026-10-20')]) === 'a', 'equals uses the day of a timestamp');
check(run([F('added', 'after', '2026-01-01')]) === 'ad', 'is after');
check(run([F('added', 'before', '2026-01-01')]) === 'b', 'is before (empty left out)');
check(run([F('added', 'last', '2', '', 'weeks')]) === 'a', 'in the last 2 weeks');
check(run([F('added', 'last', '2', '', 'years')]) === 'ab', 'in the last 2 years (future date left out)');
check(run([F('added', 'nlast', '1', '', 'months')]) === 'bcd', 'not in the last month (includes empty)');
check(run([F('added', 'next', '6', '', 'weeks')]) === 'd', 'in the next 6 weeks');
check(run([F('added', 'between', '2026-12-31', '2025-01-01')]) === 'abd', 'between, either way round');
check(run([F('added', 'nempty')]) === 'abd', 'is not empty');

console.log('Birthdays (every year)');
check(run([F('bday', 'next', '7', '', 'days')]) === 'a', 'birthday in the next 7 days (2 Nov)');
check(run([F('bday', 'last', '3', '', 'days')]) === 'b', 'birthday in the last 3 days (25 Oct, no year)');
check(run([F('bday', 'month', '2')]) === 'd', 'birthday in February (29 Feb)');
check(run([F('bday', 'eq', '2000-11-02')]) === 'a', 'birthday on a day and month');
check(PS.run([{ id: 'x', values: { bday: '01-01' } }], { match: 'all', filters: [F('bday', 'next', '10', '', 'days')] }, FIELDS, '2026-12-28').ids.join('') === 'x', 'next birthday runs over New Year');

console.log('Matching all, any, and your own logic');
const fs = [F('cat', 'eq', 'Partner'), F('dir', 'yes'), F('age', 'gt', '50'), F('teams', 'empty')];
check(run(fs.slice(0, 2)) === 'a', 'all of the following');
check(run(fs.slice(0, 2), 'any') === 'acd', 'any of the following');
check(run(fs, 'logic', '(1 AND 2) OR (3 AND 4)') === 'a', '(1 AND 2) OR (3 AND 4)');
check(run(fs, 'logic', '1 and 2 or 3') === 'ad', 'AND before OR, small letters fine');
check(run(fs, 'logic', '1 AND (2 OR 3)') === 'a', 'brackets');
check(run(fs, 'logic', 'NOT 1 AND NOT 4') === 'd', 'NOT');
check(run(fs, 'logic', '(1 OR 4) AND NOT 2') === 'bc', 'NOT with brackets');
check(run([], 'all') === 'abcd', 'no filters finds everyone');

console.log('Plain-English problems');
check(/no filter 5/.test(run(fs, 'logic', '1 AND 5')), 'filter number that doesn’t exist');
check(/isn’t closed/.test(run(fs, 'logic', '(1 AND 2')), 'missing bracket');
check(/without a matching/.test(run(fs, 'logic', '1 AND 2)')), 'extra bracket');
check(/AND or OR between/.test(run(fs, 'logic', '1 2')), 'two numbers without AND/OR');
check(/too early/.test(run(fs, 'logic', '1 AND')), 'ends too early');
check(/Type your own logic/.test(run(fs, 'logic', '  ')), 'empty logic');
check(/isn’t understood/.test(run(fs, 'logic', '1 XOR 2')), 'unknown word');
check(eq(PS.parseLogic('1 OR 3', 4).unused, [2, 4]), 'reports filters the logic leaves out');
check(run([F('first', 'eq', '')]) === 'Filter 1: fill in a value.', 'empty value');
check(run([F('age', 'gt', 'old')]) === 'Filter 1: use a number.', 'number expected');
check(run([F('added', 'last', '', '', 'days')]) === 'Filter 1: fill in how many days.', 'how many');
check(run([F('nope', 'eq', 'x')]) === 'Filter 1: choose what to search on.', 'unknown field');
check(run([F('dir', 'eq', 'x')]) === 'Filter 1: choose how to compare.', 'operator not for this kind of field');

console.log('Words and sorting');
check(PS.describe(F('age', 'gt', '18'), FIELDS.age) === 'Age is more than “18”', 'describe one value');
check(PS.describe(F('bday', 'next', '2', '', 'weeks'), FIELDS.bday) === 'Birthday is in the next 2 weeks', 'describe a span');
check(PS.describe(F('bday', 'month', '2'), FIELDS.bday) === 'Birthday is in the month February', 'describe a month');
check(PS.describe(F('teams', 'empty'), FIELDS.teams) === 'Serving is empty', 'describe no value');
check(eq([3, '', 1, 2].sort(PS.compare), [1, 2, 3, '']), 'numbers sort, empty last');
check(eq(['b10', 'B2', 'a'].sort(PS.compare), ['a', 'B2', 'b10']), 'text sorts naturally');
check(PS.valueKind('date', 'between') === 'two' && PS.valueKind('anniv', 'month') === 'month' && PS.valueKind('yesno', 'yes') === 'none', 'value boxes per operator');

console.log('Saved searches');
{
  const SF = Object.assign({}, FIELDS, {
    cat: { type: 'choice', label: 'Category', options: ['Partner', 'Attender'] }, name: { type: 'text', label: 'Name' }, email: { type: 'text', label: 'Email' },
    household: { type: 'list', label: 'Household', options: ['Sample family'] }, guardians: { type: 'list', label: 'Parents and guardians' },
    birthDate: { type: 'date', label: 'Date of birth' }, birthday: { type: 'anniv', label: 'Birthday' }
  });
  const S = (filters, match, logic) => ({ filters, match: match || 'all', logic: logic || '' });
  const save = (f, others) => PS.cantSave(S([].concat(f)), SF, others);
  const many = Array.from({ length: 30 }, (x, i) => ({ name: 'List ' + i }));
  check(save(F('cat', 'eq', 'Partner')) === '' && save([]) === '', 'a choice from a list can be saved, and a search for everyone');
  check(/already 30 saved searches/.test(save(F('cat', 'eq', 'Partner'), many)) && save(F('cat', 'eq', 'Partner'), many.slice(1)) === '', 'too many: 30 at most');
  check(PS.cantSave(S([F('nope', 'eq', 'x')]), SF) !== '' && PS.cantRun(S([F('nope', 'empty')]), SF) !== '', 'unknown field (or one this person may not see)');
  check(PS.cantRun(S([F('cat', 'gt', '1')]), SF) !== '' && PS.cantRun(S([F('toString', 'eq', 'x')]), SF) !== '', 'a comparison or field that doesn’t exist');
  check(PS.cantRun(S([F('cat', 'eq', 'Partner')], 'logic', '1 AND 2'), SF) !== '', 'logic that names a filter that isn’t there');
  check([F('name', 'has', 'Anna'), F('email', 'eq', 'a@example.com'), F('household', 'inc', 'Sample family'), F('guardians', 'inc', 'Anna Sample'), F('cat', 'eq', 'Anna Sample'), F('birthDate', 'eq', '1986-11-02'), F('birthday', 'eq', '1986-11-02'), F('birthDate', 'between', '1986-11-02', '1986-11-02')].every(f => save(f) !== ''),
    'nothing typed, no person’s or family’s name and no one person’s own date is ever kept');
  check([F('name', 'nempty'), F('email', 'empty'), F('household', 'empty'), F('birthDate', 'before', '2008-01-01'), F('birthDate', 'between', '1960-01-01', '1970-01-01'), F('birthday', 'month', '2'), F('added', 'eq', '2026-10-20'), F('age', 'gt', '18'), F('dir', 'yes')].every(f => save(f) === ''),
    '“is empty”, lists, numbers and dates that point to nobody can be saved');
  check([F('added', 'eq', 'Anna'), F('birthDate', 'before', 'Anna'), F('added', 'between', '2026-01-01', 'Anna'), F('birthday', 'month', 'Anna'), F('added', 'last', '2', '', 'Anna')].every(f => save(f) !== ''), 'no word slips in through a date, a month or a unit');
  const t = PS.tidy(S([{ field: 'email', op: 'empty', value: 'a@example.com', value2: 'x', unit: 'days' }, F('added', 'last', '2', 'x', 'weeks'), F('age', 'gt', 18, '', 'days')], 'all', 'Anna'), SF);
  check(eq(t, { match: 'all', logic: '', filters: [{ field: 'email', op: 'empty' }, { field: 'added', op: 'last', value: '2', unit: 'weeks' }, { field: 'age', op: 'gt', value: '18' }] }), 'only what the comparisons use is kept: nothing typed earlier');
  check(PS.tidy(S([], 'logic', ' 1 '), SF).logic === '1', 'your own logic is kept when it is used');
  check(PS.cleanName('  Men \n over 60  ') === 'Men over 60' && PS.cleanName('x'.repeat(80)).length === 60, 'a name is tidied and at most 60 letters');
  check(PS.nameProblem('', []) !== '' && PS.nameProblem('men', [{ name: 'Men' }]) !== '' && PS.nameProblem('Women', [{ name: 'Men' }]) === '', 'a name is needed, and only once');
}

if (fails) { console.log('\n' + fails + ' people search test(s) FAILED'); process.exit(1); }
console.log('\nAll people search tests passed');
