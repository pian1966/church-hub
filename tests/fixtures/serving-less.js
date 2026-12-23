/* "Serves less": one list of changes to a person's record for one position, and whether each serves no more than before.
 * Run against both: Serving.eases (js/serving.js, tests/serving.test.js) and the rule eases (firestore.rules, tests/rules-rostering.mjs –
 * there on a position where someone looks first, as the person themselves). Change them together. Made-up data.
 * [what it is, the record as it was, the record as it becomes, serves no more?]
 * Left out here because the shape check refuses the new record first (tests/rules-rostering.mjs, 32): unknown words in the new record. */
'use strict';
const A = '08:00', B = '10:00', C = '17:00';
const r = (frequency, times, at, pause) => Object.assign({ frequency, times: times || [] }, at ? { at } : {}, pause ? { pause } : {});
const SIX = ['1', '2', '3', '4', '5', '6'], six = (rare) => Object.fromEntries(SIX.map((s) => [s, s === rare ? 'emergency' : 'monthly']));   // six services, each with its own line
module.exports = [
  // the shared "how often"
  ['less often', r('weekly', [B]), r('monthly', [B]), true],
  ['the same', r('monthly', [B]), r('monthly', [B]), true],
  ['more often', r('monthly', [B]), r('fortnightly', [B]), false],
  ['weekly to emergency only', r('weekly'), r('emergency'), true],
  ['emergency only to quarterly', r('emergency'), r('quarterly'), false],
  ['now and then (an older word) to quarterly', r('occasional'), r('quarterly'), true],
  ['now and then to monthly', r('occasional'), r('monthly'), false],
  ['no word at all is every 2 weeks: to monthly', { times: [] }, r('monthly'), true],
  ['no word at all is every 2 weeks: to weekly', { times: [] }, r('weekly'), false],
  ['an empty word is every 2 weeks: to every 2 weeks', r(''), r('fortnightly'), true],
  ['an empty word is every 2 weeks: to weekly', r(''), r('weekly'), false],
  ['the old word "break" to anything', r('break'), r('emergency'), false],
  ['a record with a word nobody knows', r('sometimes'), r('emergency'), false],
  // the services
  ['a service dropped', r('monthly', [A, B]), r('monthly', [B]), true],
  ['from every service to some', r('monthly', []), r('monthly', [A]), true],
  ['a service added', r('monthly', [A]), r('monthly', [A, B]), false],
  ['one service swapped for another', r('monthly', [A]), r('monthly', [B]), false],
  ['from some to every service', r('monthly', [A, B]), r('monthly', []), false],
  ['no services on the record at all is every service', { frequency: 'monthly' }, r('monthly', [A]), true],
  ['services taken off the record is every service', r('monthly', [A]), { frequency: 'monthly' }, false],
  ['a service dropped, but more often', r('monthly', [A, B]), r('weekly', [B]), false],
  // a service with its own "how often"
  ['a service gets its own line', r('monthly', [A, B]), r('monthly', [A, B], { [B]: 'monthly' }), false],
  ['its own line less often', r('monthly', [A, C], { [C]: 'weekly' }), r('monthly', [A, C], { [C]: 'monthly' }), true],
  ['its own line more often', r('monthly', [A, C], { [C]: 'monthly' }), r('monthly', [A, C], { [C]: 'weekly' }), false],
  ['its own line taken away: it joins the others', r('monthly', [A, C], { [C]: 'weekly' }), r('monthly', [A, C]), true],
  ['one line less often, another more often', r('quarterly', [A, B, C], { [B]: 'monthly', [C]: 'monthly' }), r('quarterly', [A, B, C], { [B]: 'quarterly', [C]: 'weekly' }), false],
  ['six lines, all less often', r('monthly', ['1', '2', '3', '4', '5', '6'], { 1: 'weekly', 2: 'weekly', 3: 'weekly', 4: 'weekly', 5: 'weekly', 6: 'monthly' }),
    r('monthly', ['1', '2', '3', '4', '5', '6'], { 1: 'monthly', 2: 'monthly', 3: 'monthly', 4: 'monthly', 5: 'monthly', 6: 'monthly' }), true],
  ['six lines, only the last more often', r('monthly', ['1', '2', '3', '4', '5', '6'], { 1: 'weekly', 2: 'weekly', 3: 'weekly', 4: 'weekly', 5: 'weekly', 6: 'monthly' }),
    r('monthly', ['1', '2', '3', '4', '5', '6'], { 1: 'monthly', 2: 'monthly', 3: 'monthly', 4: 'monthly', 5: 'monthly', 6: 'weekly' }), false],
  ['a line swapped for one on another service', r('monthly', [A, B, C], { [C]: 'monthly' }), r('monthly', [A, B, C], { [B]: 'monthly' }), false],
  ['dropped the shared service: the word on the record stays', r('monthly', [A, C], { [C]: 'weekly' }), r('monthly', [C], { [C]: 'weekly' }), true],
  ['dropped the shared service, but the word on the record went up', r('monthly', [A, C], { [C]: 'weekly' }), r('weekly', [C], { [C]: 'weekly' }), false],
  // …taken away while the service stays: only when the word for the others is no more often than its line was (step B1c)
  ['a rarer line taken away, both services kept', r('weekly', [A, C], { [C]: 'quarterly' }), r('weekly', [A, C]), false],
  ['…and only that service kept', r('weekly', [A, C], { [C]: 'quarterly' }), r('weekly', [C]), false],
  ['…with the word as rare as the line was', r('weekly', [A, C], { [C]: 'quarterly' }), r('quarterly', [C]), true],
  ['…with a rarer word', r('weekly', [A, C], { [C]: 'quarterly' }), r('emergency', [A, C]), true],
  ['…the line went with its service', r('weekly', [A, C], { [C]: 'quarterly' }), r('weekly', [A]), true],
  ['…at every service', r('weekly', [], { [C]: 'quarterly' }), r('weekly', []), false],
  ['all six lines taken away, the word rarer than every one', r('quarterly', SIX, six()), r('quarterly', SIX), true]
].concat(SIX.map((s) => ['all six lines taken away, line ' + s + ' rarer than the word', r('quarterly', SIX, six(s)), r('quarterly', SIX), false])).concat([
  // breaks are free
  ['a break of the position', r('weekly', [B]), r('weekly', [B], null, { '*': '' }), true],
  ['a break of one service, with a last day', r('weekly', [A, B]), r('weekly', [A, B], null, { [B]: '2027-03-31' }), true],
  ['a break ended', r('weekly', [B], null, { '*': '' }), r('weekly', [B]), true],
  ['a break ended, and more often', r('monthly', [B], null, { '*': '' }), r('weekly', [B]), false]
]);
