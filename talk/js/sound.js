/* Sound training: record the learner's own sounds (mic), hand-written MFCC features, DTW nearest-neighbour matching.
   Samples are stored in IndexedDB on this device only. Also the Dino game, which uses the same engine. */
(function () {
  'use strict';
  var T = window.Talk, $ = T.$, $$ = T.$$, el = T.el, esc = T.esc;
  var S = T.Sound = {};

  /* ---------- FFT + MFCC ---------- */
  function fft(re, im) { // in-place radix-2
    var n = re.length, i, j, k, l;
    for (i = 1, j = 0; i < n; i++) { var bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { var t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (l = 2; l <= n; l <<= 1) {
      var ang = -2 * Math.PI / l, wr = Math.cos(ang), wi = Math.sin(ang);
      for (i = 0; i < n; i += l) { var cr = 1, ci = 0; for (k = 0; k < l / 2; k++) {
        var a = i + k, b = a + l / 2, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; var nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
    }
  }
  var SR = 16000, FRAME = 400, HOP = 160, NFFT = 512, NMEL = 26, NCEP = 13, melBank = null, dct = null;
  function mel(f) { return 2595 * Math.log10(1 + f / 700); }
  function imel(m) { return 700 * (Math.pow(10, m / 2595) - 1); }
  function initBanks() {
    if (melBank) return;
    var lo = mel(60), hi = mel(7600), pts = [];
    for (var i = 0; i < NMEL + 2; i++) pts.push(Math.floor((NFFT + 1) * imel(lo + (hi - lo) * i / (NMEL + 1)) / SR));
    melBank = [];
    for (var m = 1; m <= NMEL; m++) { var f = new Float32Array(NFFT / 2 + 1);
      for (var k = pts[m - 1]; k < pts[m]; k++) f[k] = (k - pts[m - 1]) / Math.max(1, pts[m] - pts[m - 1]);
      for (k = pts[m]; k < pts[m + 1]; k++) f[k] = (pts[m + 1] - k) / Math.max(1, pts[m + 1] - pts[m]);
      melBank.push(f); }
    dct = []; for (var c = 0; c < NCEP; c++) { var row = new Float32Array(NMEL); for (var j = 0; j < NMEL; j++) row[j] = Math.cos(Math.PI * c * (j + 0.5) / NMEL); dct.push(row); }
  }
  function resample(pcm, from) {
    if (from === SR) return pcm;
    var ratio = from / SR, n = Math.floor(pcm.length / ratio), out = new Float32Array(n);
    for (var i = 0; i < n; i++) { var x = i * ratio, i0 = Math.floor(x), f = x - i0; out[i] = pcm[i0] * (1 - f) + (pcm[i0 + 1] || 0) * f; }
    return out;
  }
  /* PCM (any rate) -> array of 12-dim MFCC frames (c1..c12) with mean normalisation + deltas */
  S.mfcc = function (pcm, rate) {
    initBanks();
    var x = resample(pcm, rate || SR), frames = [], ham = new Float32Array(FRAME);
    for (var i = 0; i < FRAME; i++) ham[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (FRAME - 1));
    for (var s = 0; s + FRAME <= x.length; s += HOP) {
      var re = new Float32Array(NFFT), im = new Float32Array(NFFT);
      for (i = 0; i < FRAME; i++) re[i] = (x[s + i] - 0.97 * (x[s + i - 1] || 0)) * ham[i];
      fft(re, im);
      var pow = new Float32Array(NFFT / 2 + 1); for (i = 0; i <= NFFT / 2; i++) pow[i] = (re[i] * re[i] + im[i] * im[i]) / NFFT;
      var logm = new Float32Array(NMEL);
      for (var m = 0; m < NMEL; m++) { var e = 0, fb = melBank[m]; for (i = 0; i < fb.length; i++) e += fb[i] * pow[i]; logm[m] = Math.log(e + 1e-10); }
      var cep = []; for (var c = 1; c < NCEP; c++) { var v = 0; for (m = 0; m < NMEL; m++) v += dct[c][m] * logm[m]; cep.push(v); }
      frames.push(cep);
    }
    if (!frames.length) return frames;
    var D = frames[0].length, mean = new Array(D).fill(0);
    frames.forEach(function (f) { for (var d = 0; d < D; d++) mean[d] += f[d] / frames.length; });
    frames = frames.map(function (f) { return f.map(function (v, d) { return v - mean[d]; }); });
    // deltas (velocity) for better discrimination
    return frames.map(function (f, t) { var a = frames[Math.max(0, t - 2)], b = frames[Math.min(frames.length - 1, t + 2)]; return f.concat(f.map(function (_, d) { return (b[d] - a[d]) / 4; })); })
      .filter(function (_, t) { return t % 2 === 0; }) // 50 frames/s is enough
      .map(function (f) { return f.map(function (v) { return Math.round(v * 1000) / 1000; }); });
  };
  /* DTW distance with a Sakoe-Chiba band, normalised by path length. Shared with the movement layer. */
  S.dtw = function (a, b, band) {
    var n = a.length, m = b.length; if (!n || !m) return Infinity;
    var w = Math.max(Math.abs(n - m), Math.floor(Math.max(n, m) * (band || 0.4)));
    var prev = new Float64Array(m + 1).fill(Infinity), cur = new Float64Array(m + 1);
    prev[0] = 0;
    for (var i = 1; i <= n; i++) {
      cur.fill(Infinity);
      var lo = Math.max(1, i - w), hi = Math.min(m, i + w);
      for (var j = lo; j <= hi; j++) {
        var ai = a[i - 1], bj = b[j - 1], d = 0;
        for (var k = 0; k < ai.length; k++) { var t = ai[k] - bj[k]; d += t * t; }
        d = Math.sqrt(d);
        cur[j] = d + Math.min(prev[j], cur[j - 1], prev[j - 1]);
      }
      var tmp = prev; prev = cur; cur = tmp;
    }
    return prev[m] / (n + m);
  };

  /* ---------- microphone capture with voice-activity detection ---------- */
  var stream = null;
  S.getMic = function () {
    if (stream && stream.active) return Promise.resolve(stream);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return Promise.reject(new Error('This browser has no microphone access.'));
    return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }).then(function (s) { stream = s; return s; });
  };
  S.releaseMic = function () { if (stream) { stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; } };
  /* Resolves {pcm, rate} for one utterance, or null if no sound was heard. */
  S.capture = function (opts) {
    opts = opts || {};
    var maxWait = opts.maxWait || 7000, maxLen = opts.maxLen || 3000, meter = opts.meter;
    return S.getMic().then(function (st) { return new Promise(function (resolve) {
      var ctx = T.ac(), src = ctx.createMediaStreamSource(st), proc = ctx.createScriptProcessor(1024, 1, 1), sink = ctx.createGain();
      sink.gain.value = 0; src.connect(proc); proc.connect(sink); sink.connect(ctx.destination);
      var rate = ctx.sampleRate, chunks = [], pre = [], started = false, silentMs = 0, t0 = performance.now(), floor = null, calib = [], voicedMs = 0;
      function finish(ok) {
        proc.onaudioprocess = null; try { src.disconnect(); proc.disconnect(); } catch (e) {}
        if (meter) meter.style.width = '0';
        if (!ok || !chunks.length || voicedMs < 120) return resolve(null);
        var len = chunks.reduce(function (a, c) { return a + c.length; }, 0), pcm = new Float32Array(len), o = 0;
        chunks.forEach(function (c) { pcm.set(c, o); o += c.length; });
        resolve({ pcm: pcm, rate: rate });
      }
      proc.onaudioprocess = function (e) {
        var d = new Float32Array(e.inputBuffer.getChannelData(0)), rms = 0;
        for (var i = 0; i < d.length; i++) rms += d[i] * d[i]; rms = Math.sqrt(rms / d.length);
        var ms = d.length / rate * 1000, el = performance.now() - t0;
        if (meter) meter.style.width = Math.min(100, rms * 600) + '%';
        if (floor === null) { calib.push(rms); if (calib.length * ms >= 150) { calib.sort(); floor = calib[Math.floor(calib.length / 2)]; } }
        var thr = Math.max(0.012, (floor || 0) * 3);
        if (!started) {
          pre.push(d); if (pre.length > 4) pre.shift();
          if (floor !== null && rms > thr) { started = true; chunks = pre.slice(); voicedMs = ms; }
          else if (el > maxWait) finish(false);
          return;
        }
        chunks.push(d);
        if (rms > thr * 0.7) { silentMs = 0; voicedMs += ms; } else silentMs += ms;
        var len = chunks.length * ms;
        if (silentMs > 450 || len > maxLen) finish(true);
      };
    }); });
  };

  /* ---------- sample store ---------- */
  S.samples = [];
  S.load = function () { return T.idbAll('sounds').then(function (a) { S.samples = a || []; return S.samples; }).catch(function () { return []; }); };
  S.targets = function () {
    var list = [];
    T.TALK_TARGET_ORDER.forEach(function (id) { var c = T.Board.cards[id]; if (c) list.push({ id: id, label: c.label, phrase: c.phrase }); });
    for (var n = 1; n <= 20; n++) list.push({ id: 'num-' + n, label: 'Number ' + n, phrase: TalkNumbers.numberToWords(n).words });
    return list;
  };
  S.targetInfo = function (id) {
    if (/^num-/.test(id)) { var n = +id.slice(4); return { id: id, label: String(n), phrase: TalkNumbers.numberToWords(n).words, number: n }; }
    var c = T.Board.cards[id]; return c ? { id: id, label: c.label, phrase: c.phrase } : { id: id, label: id, phrase: id };
  };
  S.addSample = function (target, frames, source) {
    var rec = { target: target, frames: frames, source: source || 'trainer', t: Date.now() };
    return T.idbAdd('sounds', rec).then(function (id) { rec.id = id; S.samples.push(rec); T.emit('trained', { kind: 'sound', target: target }); T.emit('mission', 'train'); return rec; });
  };
  S.counts = function () { var c = {}; S.samples.forEach(function (s) { c[s.target] = (c[s.target] || 0) + 1; }); return c; };
  /* Top-3 targets by nearest-neighbour DTW distance */
  S.match = function (frames) {
    var best = {};
    S.samples.forEach(function (s) { var d = S.dtw(frames, s.frames, 0.5); if (best[s.target] == null || d < best[s.target]) best[s.target] = d; });
    var arr = Object.keys(best).map(function (k) { return { target: k, dist: best[k] }; }).sort(function (a, b) { return a.dist - b.dist; });
    if (arr.length) {
      var d0 = arr[0].dist, d1 = arr[1] ? arr[1].dist : d0 * 1.6;
      arr.forEach(function (g) { g.conf = Math.max(0, Math.min(1, (d1 - g.dist) / d1 + (g === arr[0] ? 0.5 : 0))); });
    }
    return arr.slice(0, 3);
  };
  S.showTrained = function (id) { var p = $('[data-trained="' + id + '"]'); if (!p) return; var n = S.counts()[id] || 0; p.textContent = n ? '🎤 The learner\'s own sound is trained (' + n + ' samples).' : ''; };

  /* ---------- Talk mode: listen, guess, confirm or correct ---------- */
  S.listen = function () {
    if (!S.samples.length) { T.toast('No sounds trained yet. A grown-up can train sounds in Grown-ups.'); return Promise.resolve(null); }
    var btn = $('#listen-btn'); btn.textContent = '👂 Listening…'; btn.disabled = true;
    T.play('listen-now');
    return S.capture({}).then(function (r) {
      btn.textContent = '🎤 Listen'; btn.disabled = false;
      if (!r) { T.toast('I did not hear a sound. Try again.'); return null; }
      var frames = S.mfcc(r.pcm, r.rate), g = S.match(frames);
      S.lastFrames = frames; S.lastGuesses = g;
      S.showGuesses(g, frames, 'sound');
      return g;
    }).catch(function (e) { btn.textContent = '🎤 Listen'; btn.disabled = false; T.toast('Microphone: ' + e.message); return null; });
  };
  S.showGuesses = function (g, frames, source) {
    var box = $('#guess'); box.hidden = false;
    if (!g.length) { box.innerHTML = '<p>No match. Train more sounds.</p>'; return; }
    var top = S.targetInfo(g[0].target);
    T.emit('attempt', { id: g[0].target, label: top.label, phrase: top.phrase, source: source, guesses: g.map(function (x) { return { id: x.target, label: S.targetInfo(x.target).label, dist: x.dist }; }) });
    if (!/^num-/.test(g[0].target)) { var w = T.Board.expand(g[0].target, {}); if (w) { var b = w.querySelector('.card'); b.classList.add('hl'); setTimeout(function () { b.classList.remove('hl'); }, 4000); } }
    box.innerHTML = '<p class="kid">I think you said:</p><div class="btnrow">' + g.map(function (x, i) {
      var info = S.targetInfo(x.target);
      return '<button type="button" class="big gbtn' + (i === 0 ? ' go' : '') + '" data-confirm="' + x.target + '">✅ ' + esc(info.label) + ' <small>(' + Math.round(x.conf * 100) + '%)</small></button>';
    }).join('') + '<button type="button" class="big gbtn" data-correct="1">❌ Something else</button><button type="button" class="small" data-close="1">Close</button></div>';
    box._frames = frames; box._source = source;
  };
  S.confirm = function (target, frames, source) {
    $('#guess').hidden = true;
    if (frames) { if (source === 'movement' && T.Camera) T.Camera.addSample(target, frames, 'confirmed'); else S.addSample(target, frames, 'confirmed'); }
    var info = S.targetInfo(target);
    T.log('confirm', info.phrase, { id: target, source: source || 'sound' });
    if (/^num-/.test(target)) { var w = TalkNumbers.numberToWords(info.number); T.playSeq(TalkNumbers.wordAudioKeys(w.tokens), w.words); }
    else T.Board.use(target, source || 'sound');
  };
  S.correctPicker = function (frames, source) {
    var box = $('#guess');
    box.innerHTML = '<label class="kid" for="correct-sel">Which card was it?</label> <select id="correct-sel">' + S.targets().map(function (t) { return '<option value="' + t.id + '">' + esc(t.label) + '</option>'; }).join('') + '</select> <button type="button" class="big go" data-correct-ok="1">✅ That one</button>';
    box._frames = frames; box._source = source;
  };

  /* ---------- Grown-ups: trainer UI ---------- */
  S.renderTrainer = function (host) {
    if (!host) return;
    var counts = S.counts();
    host.innerHTML = '<p>Pick a card or a number. Then press Record and let the learner make <b>their own sound</b> for it. Do this 3 to 5 times, on different days if you can. Sounds stay on this device.</p>' +
      '<label>Card or number <select id="tr-target">' + S.targets().map(function (t) { return '<option value="' + t.id + '">' + esc(t.label) + (counts[t.id] ? ' (' + counts[t.id] + ')' : '') + '</option>'; }).join('') + '</select></label>' +
      '<div class="btnrow"><button type="button" class="big go" id="tr-rec">⏺ Record a sample</button></div><div class="meter" aria-hidden="true"><i id="tr-meter"></i></div><p id="tr-msg" aria-live="polite"></p>' +
      '<h4>Trained so far</h4><ul id="tr-list">' + Object.keys(counts).map(function (k) { return '<li>' + esc(S.targetInfo(k).label) + ': ' + counts[k] + ' samples ' + (counts[k] < 3 ? '(add ' + (3 - counts[k]) + ' more)' : '✅') + ' <button type="button" class="small" data-del="' + k + '">Delete</button></li>'; }).join('') + '</ul>';
    $('#tr-rec', host).addEventListener('click', function () { S.recordForTarget($('#tr-target', host).value, 'trainer', $('#tr-msg', host), $('#tr-meter', host)).then(function () { var v = $('#tr-target', host).value, m = $('#tr-msg', host).textContent; S.renderTrainer(host); $('#tr-target', host).value = v; $('#tr-msg', host).textContent = m; }); });
    $$('[data-del]', host).forEach(function (b) { b.addEventListener('click', function () {
      var k = b.dataset.del; Promise.all(S.samples.filter(function (s) { return s.target === k; }).map(function (s) { return T.idbDel('sounds', s.id); })).then(function () { S.samples = S.samples.filter(function (s) { return s.target !== k; }); S.renderTrainer(host); });
    }); });
  };
  S.recordForTarget = function (target, source, msg, meter) {
    if (msg) msg.textContent = 'Get ready… make the sound now!';
    T.play('record-now');
    return new Promise(function (r) { setTimeout(r, T.testMode ? 50 : 900); }).then(function () { return S.capture({ meter: meter }); }).then(function (r) {
      if (!r) { if (msg) msg.textContent = 'I did not hear a sound. Try again, a little louder.'; return null; }
      var frames = S.mfcc(r.pcm, r.rate);
      return S.addSample(target, frames, source).then(function (rec) { if (msg) msg.textContent = '✅ Saved! (' + (S.counts()[target]) + ' samples for ' + S.targetInfo(target).label + ')'; T.sfx('pop'); return rec; });
    }).catch(function (e) { if (msg) msg.textContent = 'Microphone problem: ' + e.message; return null; });
  };

  /* ---------- Dino game ---------- */
  var DINO_ASKS = ['hungry', 'thirsty', 'tired', 'bathroom', 'help', 'more', 'playball', 'walk', 'hug', 'yes', 'no'];
  S.dinoIdx = 0;
  var DINO_SVG = '<svg class="dino" id="dino" viewBox="0 0 200 160" role="img" aria-label="A friendly green dinosaur"><g stroke="#111" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' +
    '<path d="M30 120 q-20 -10 -18 -30 q30 10 40 10" fill="#66BB6A"/><ellipse cx="95" cy="105" rx="55" ry="38" fill="#66BB6A"/>' +
    '<path d="M120 80 q10 -50 45 -50 q25 0 25 25 q0 20 -25 22 l-20 2 q-5 15 -15 20z" fill="#66BB6A"/>' +
    '<circle cx="168" cy="48" r="6" fill="#fff"/><circle cx="170" cy="48" r="3" fill="#111"/><path d="M160 66 q12 8 24 -2" fill="none"/>' +
    '<path d="M70 70 l8 -14 l8 12 M90 66 l8 -15 l8 13 M110 68 l7 -13 l7 12" fill="#FFD54F"/>' +
    '<path d="M70 138 v14 h14 v-12 M110 138 v14 h14 v-12" fill="#66BB6A"/><ellipse cx="100" cy="112" rx="28" ry="18" fill="#C8E6C9"/></g></svg>';
  S.renderDino = function () {
    var p = $('#play-dino'), id = DINO_ASKS[S.dinoIdx % DINO_ASKS.length], c = T.Board.cards[id] || T.Board.cards.help;
    var n = S.counts()[c.id] || 0;
    p.innerHTML = '<div class="screenhead"><h3>🦕 Teach Dino your sounds</h3><button type="button" class="howbtn" data-narr="how-dino">🔊 How to play</button></div>' + DINO_SVG +
      '<p class="kid" id="dino-say">Dino asks: “' + esc(c.phrase) + '” What is your sound?</p>' +
      '<div class="dinocard"><div class="cardwrap"><div class="card t-' + c.type + '">' + T.Board.svg(c.icon, c.label) + '<span class="word">' + esc(c.label) + '</span></div></div></div>' +
      '<div class="btnrow" style="justify-content:center"><button type="button" class="huge go" id="dino-rec">🎤 Make my sound</button><button type="button" class="big" id="dino-next">➡️ Next</button><button type="button" class="big" id="dino-guess">🤔 Dino, guess my sound!</button></div>' +
      '<div class="meter" aria-hidden="true"><i id="dino-meter"></i></div><p id="dino-msg" aria-live="polite">Dino knows ' + n + ' of your sounds for this.</p>';
    $('#dino-rec').addEventListener('click', function () { S.dinoRecord(c.id); });
    $('#dino-next').addEventListener('click', function () { S.dinoIdx++; S.renderDino(); });
    $('#dino-guess').addEventListener('click', S.dinoGuess);
    T.say(c.phrase, 'p-' + c.id);
  };
  S.dinoRecord = function (id) {
    T.play('dino-ask');
    return S.recordForTarget(id, 'dino', $('#dino-msg'), $('#dino-meter')).then(function (rec) {
      if (!rec) { T.play('dino-again'); return null; }
      var d = $('#dino'); if (d) { d.classList.remove('happy'); void d.getBoundingClientRect(); d.classList.add('happy'); }
      T.sfx('yay'); T.play('dino-yay'); T.emit('mission', 'dino'); T.stats.dino = (T.stats.dino || 0) + 1;
      return rec;
    });
  };
  S.dinoGuess = function () {
    if (!S.samples.length) { T.toast('Teach Dino a sound first!'); return; }
    $('#dino-msg').textContent = 'Dino is listening…';
    S.capture({}).then(function (r) {
      if (!r) { $('#dino-msg').textContent = 'Dino did not hear anything.'; return; }
      var g = S.match(S.mfcc(r.pcm, r.rate)); if (!g.length) return;
      var info = S.targetInfo(g[0].target);
      $('#dino-msg').textContent = 'Dino thinks you said: ' + info.label + '!';
      T.play('dino-match').then(function () { T.say(info.phrase, /^num-/.test(info.id) ? null : 'p-' + info.id); });
    });
  };

  S.init = function () {
    T.TALK_TARGET_ORDER = [];
    TALK_DATA.columns.slice().reverse().forEach(function (col) { col.groups.forEach(function (g) { g.cards.forEach(function (c) { if (!c.placeholder) T.TALK_TARGET_ORDER.push(c.id); }); }); });
    S.load();
    $('#listen-btn').addEventListener('click', S.listen);
    $('#guess').addEventListener('click', function (e) {
      var b = e.target.closest('button'), box = $('#guess'); if (!b) return;
      if (b.dataset.confirm) S.confirm(b.dataset.confirm, box._frames, box._source);
      else if (b.dataset.correct) S.correctPicker(box._frames, box._source);
      else if (b.dataset.correctOk) S.confirm($('#correct-sel').value, box._frames, box._source);
      else if (b.dataset.close) box.hidden = true;
    });
  };
})();
