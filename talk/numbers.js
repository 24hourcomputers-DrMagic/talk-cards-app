/* Number reader: whole numbers 0 .. 999,999,999,999 to English words. Classic script + Node export for unit tests. */
(function (root) {
  var ONES = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
  var TENS = ['', '', 'twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
  var SCALES = ['', 'thousand', 'million', 'billion'];
  function under1000(n) { // n in 1..999 -> array of word tokens
    var out = [];
    var h = Math.floor(n / 100), r = n % 100;
    if (h) { out.push(ONES[h], 'hundred'); }
    if (r) {
      if (r < 20) out.push(ONES[r]);
      else { var t = Math.floor(r / 10), o = r % 10; out.push(o ? TENS[t] + '-' + ONES[o] : TENS[t]); }
    }
    return out;
  }
  /* Returns {words: "six hundred twenty-one", tokens: [...]} or throws on bad input. */
  function numberToWords(input) {
    var s = String(input).replace(/[,\s_]/g, '');
    if (!/^\d+$/.test(s)) throw new Error('Please type a whole number, like 66 or 621.');
    s = s.replace(/^0+(?=\d)/, '');
    if (s.length > 12) throw new Error('That number is too big. Try one under a trillion.');
    var n = parseInt(s, 10);
    if (n === 0) return { words: 'zero', tokens: ['zero'] };
    var tokens = [], scale = 0, groups = [];
    while (n > 0) { groups.push(n % 1000); n = Math.floor(n / 1000); }
    for (var i = groups.length - 1; i >= 0; i--) {
      if (!groups[i]) continue;
      tokens = tokens.concat(under1000(groups[i]));
      if (SCALES[i]) tokens.push(SCALES[i]);
    }
    return { words: tokens.join(' '), tokens: tokens };
  }
  /* Audio keys for the pre-recorded word MP3s, so the reader works offline with no device voice. */
  function wordAudioKeys(tokens) {
    var keys = [];
    tokens.forEach(function (t) { t.split('-').forEach(function (p) { keys.push('w-' + p); }); });
    return keys;
  }
  var api = { numberToWords: numberToWords, wordAudioKeys: wordAudioKeys };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.TalkNumbers = api;
})(this);
