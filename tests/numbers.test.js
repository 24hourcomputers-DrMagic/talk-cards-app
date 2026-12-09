const assert = require('assert');
const { numberToWords: w, wordAudioKeys } = require('../talk/numbers.js');
const cases = {
  0: 'zero', 1: 'one', 7: 'seven', 10: 'ten', 11: 'eleven', 13: 'thirteen', 19: 'nineteen', 20: 'twenty', 21: 'twenty-one',
  40: 'forty', 66: 'sixty-six', 99: 'ninety-nine', 100: 'one hundred', 101: 'one hundred one', 110: 'one hundred ten',
  115: 'one hundred fifteen', 200: 'two hundred', 621: 'six hundred twenty-one', 999: 'nine hundred ninety-nine',
  1000: 'one thousand', 1001: 'one thousand one', 1010: 'one thousand ten', 1100: 'one thousand one hundred',
  2024: 'two thousand twenty-four', 10000: 'ten thousand', 12345: 'twelve thousand three hundred forty-five',
  100000: 'one hundred thousand', 100001: 'one hundred thousand one', 250075: 'two hundred fifty thousand seventy-five',
  999999: 'nine hundred ninety-nine thousand nine hundred ninety-nine', 1000000: 'one million',
  1000001: 'one million one', 7000300: 'seven million three hundred', 999999999999: 'nine hundred ninety-nine billion nine hundred ninety-nine million nine hundred ninety-nine thousand nine hundred ninety-nine'
};
let n = 0;
for (const [k, v] of Object.entries(cases)) { assert.strictEqual(w(k).words, v, k); n++; }
assert.strictEqual(w('1,234').words, 'one thousand two hundred thirty-four'); n++;
assert.strictEqual(w('007').words, 'seven'); n++;
assert.strictEqual(w(' 66 ').words, 'sixty-six'); n++;
for (const bad of ['-5', '3.5', 'abc', '', '1000000000000']) { assert.throws(() => w(bad)); n++; }
assert.deepStrictEqual(wordAudioKeys(w(621).tokens), ['w-six', 'w-hundred', 'w-twenty', 'w-one']); n++;
// exhaustive sanity over 0..999,999: no doubled spaces, no "zero" inside, hyphen only between tens and ones
for (let i = 0; i <= 999999; i++) {
  const s = w(i).words;
  if (i && /zero/.test(s) || /  /.test(s) || /-(?!one|two|three|four|five|six|seven|eight|nine)/.test(s)) throw new Error('bad ' + i + ' ' + s);
}
// round-trip parse back to a number for every value 0..999,999
const V = { zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90 };
function parse(s) { let total = 0, cur = 0; for (const t of s.split(' ')) { if (t === 'hundred') cur *= 100; else if (t === 'thousand') { total += cur * 1000; cur = 0; } else cur += t.split('-').reduce((a, p) => a + V[p], 0); } return total + cur; }
for (let i = 0; i <= 999999; i++) if (parse(w(i).words) !== i) throw new Error('round trip ' + i);
console.log('numbers.test.js: ' + n + ' explicit cases + 1,000,000 exhaustive round-trip checks passed');
