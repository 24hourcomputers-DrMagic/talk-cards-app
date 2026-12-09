/* Superhero avatar + WebAudio voice changer. The kid's hero voice can become the narrator. All local. */
(function () {
  'use strict';
  var T = window.Talk, $ = T.$, $$ = T.$$, el = T.el, esc = T.esc;
  var H = T.Hero = {};
  H.PRESETS = {
    mighty: { label: '💪 Mighty', rate: 0.82, low: 9, high: 0, echo: 0.16, fb: 0.28, drive: 0.25 },
    rocket: { label: '🚀 Rocket', rate: 1.3, low: 0, high: 7, echo: 0.08, fb: 0.2, drive: 0 },
    robot: { label: '🤖 Robot', rate: 1.0, low: 0, high: 3, echo: 0.05, fb: 0.15, drive: 0.1, ring: 55 },
    giant: { label: '🦖 Giant', rate: 0.68, low: 12, high: -6, echo: 0.32, fb: 0.35, drive: 0.15 }
  };
  H.lines = {}; // key -> {pcm, rate}
  H.voice = null;
  H.LINE_KEYS = [['welcome', 'Welcome'], ['how-everyday', 'Everyday column'], ['how-happy', 'Happy Times column'], ['how-important', 'Important column'], ['how-learn', 'Learn']];

  function curve(amount) { var n = 1024, c = new Float32Array(n), k = amount * 50; for (var i = 0; i < n; i++) { var x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); } return c; }
  /* Build the effect chain: input -> [ring] -> low shelf -> high shelf (formant-ish) -> drive -> echo -> out */
  H.chain = function (ctx, presetKey, input) {
    var p = H.PRESETS[presetKey] || H.PRESETS.mighty, node = input;
    if (p.ring) { var g = ctx.createGain(); g.gain.value = 0; var o = ctx.createOscillator(); o.frequency.value = p.ring; o.connect(g.gain); o.start(); node.connect(g); node = g; H._osc = o; }
    var lo = ctx.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 250; lo.gain.value = p.low;
    var pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = p.rate < 1 ? 700 : 2200; pk.Q.value = 1.4; pk.gain.value = 5;
    var hi = ctx.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 3000; hi.gain.value = p.high;
    node.connect(lo); lo.connect(pk); pk.connect(hi); node = hi;
    if (p.drive) { var ws = ctx.createWaveShaper(); ws.curve = curve(p.drive); node.connect(ws); node = ws; }
    var out = ctx.createGain(); out.gain.value = 0.9; node.connect(out);
    if (p.echo) { var d = ctx.createDelay(1); d.delayTime.value = p.echo; var fb = ctx.createGain(); fb.gain.value = p.fb; node.connect(d); d.connect(fb); fb.connect(d); d.connect(out); }
    var comp = ctx.createDynamicsCompressor(); out.connect(comp);
    return comp;
  };
  H.playPCM = function (rec, presetKey) {
    var ctx = T.ac(); if (!ctx || !rec) return Promise.resolve();
    var buf = ctx.createBuffer(1, rec.pcm.length, rec.rate); buf.copyToChannel(rec.pcm, 0);
    var src = ctx.createBufferSource(); src.buffer = buf; src.playbackRate.value = (H.PRESETS[presetKey] || H.PRESETS.mighty).rate;
    var out = H.chain(ctx, presetKey, src); out.connect(ctx.destination);
    T.stats.heroPlays = (T.stats.heroPlays || 0) + 1;
    return new Promise(function (res) { src.onended = res; src.start(); });
  };
  /* Default narration MP3s in the hero voice style: pitch via playbackRate (no pitch preservation) + effects when allowed */
  var mes = null;
  H.applyToPlayer = function (a) {
    var p = H.PRESETS[T.s.hero.preset] || H.PRESETS.mighty;
    a.preservesPitch = false; a.mozPreservesPitch = false; a.webkitPreservesPitch = false; a.playbackRate = p.rate;
    if (T.isFile) return; // file:// media is opaque to WebAudio; keep the pitch effect only
    try {
      var ctx = T.ac(); if (!ctx || ctx.state !== 'running') { if (ctx && ctx.resume) ctx.resume(); return; } // never route into a suspended context (would silence narration)
      if (!mes) mes = ctx.createMediaElementSource(a);
      mes.disconnect(); var out = H.chain(ctx, T.s.hero.preset, mes); out.connect(ctx.destination); H.routed = true;
    } catch (e) { console.warn(e); }
  };
  H.clearPlayer = function (a) {
    a.preservesPitch = true; a.mozPreservesPitch = true; a.webkitPreservesPitch = true;
    if (mes && H.routed) { try { mes.disconnect(); mes.connect(T.ac().destination); } catch (e) {} H.routed = false; }
  };
  H.hasLine = function (key) { return !!H.lines[key]; };
  H.playLine = function (key) {
    var text = (TALK_TEXT.narr[key] || '');
    T.caption(text, T.s.hero.name || 'My hero');
    return H.playPCM(H.lines[key], T.s.hero.preset);
  };
  H.load = function () {
    return T.idbAll('hero').then(function (all) { (all || []).forEach(function (r) { if (r.id === 'voice') H.voice = r; else if (/^line-/.test(r.id)) H.lines[r.id.slice(5)] = r; }); }).catch(function () {});
  };
  H.record = function (id, msg, meter) {
    if (msg) msg.textContent = 'Recording… speak now!';
    return T.Sound.capture({ maxLen: id === 'voice' ? 5000 : 15000, meter: meter }).then(function (r) {
      if (!r) { if (msg) msg.textContent = 'I did not hear you. Try again.'; return null; }
      var rec = { id: id, pcm: r.pcm, rate: r.rate, t: Date.now() };
      return T.idbPut('hero', rec).then(function () { if (id === 'voice') H.voice = rec; else H.lines[id.slice(5)] = rec; if (msg) msg.textContent = '✅ Saved!'; T.sfx('pop'); return rec; });
    }).catch(function (e) { if (msg) msg.textContent = 'Microphone: ' + e.message; });
  };

  /* ---------- avatar ---------- */
  var EMBLEMS = { star: 'M0 -14 L4 -4 L14 -4 L6 3 L9 13 L0 7 L-9 13 L-6 3 L-14 -4 L-4 -4Z', bolt: 'M-4 -15 L8 -15 L1 -2 L9 -2 L-6 16 L-2 2 L-9 2Z', heart: 'M0 12 C-18 0 -12 -14 0 -6 C12 -14 18 0 0 12Z', leaf: 'M-10 10 C-10 -10 10 -14 12 -12 C12 0 4 12 -10 10Z M-10 10 L6 -6' };
  H.svg = function (h) {
    h = h || T.s.hero;
    return '<svg class="hero-svg" viewBox="0 0 160 200" role="img" aria-label="' + esc((h.name || 'My hero') + ' superhero avatar') + '"><g stroke="#111" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">' +
      (h.capeOn ? '<path d="M50 70 L22 175 Q80 190 138 175 L110 70Z" fill="' + esc(h.cape) + '"/>' : '') +
      '<rect x="52" y="68" width="56" height="70" rx="18" fill="' + esc(h.body) + '"/>' +
      '<circle cx="80" cy="42" r="26" fill="#FFCC99"/><path d="M56 36 Q80 20 104 36 L104 44 L56 44Z" fill="' + esc(h.body) + '"/>' +
      '<circle cx="71" cy="42" r="3" fill="#111"/><circle cx="89" cy="42" r="3" fill="#111"/><path d="M70 52 Q80 60 90 52" fill="none"/>' +
      '<rect x="56" y="136" width="20" height="44" rx="8" fill="' + esc(h.body) + '"/><rect x="84" y="136" width="20" height="44" rx="8" fill="' + esc(h.body) + '"/>' +
      '<path d="M52 80 L30 110 M108 80 L130 56" fill="none" stroke-width="10"/>' +
      '<g transform="translate(80 100)"><circle r="18" fill="#FFEB3B"/><path d="' + EMBLEMS[h.emblem] + '" fill="#E53935"/></g></g>' +
      '<text x="80" y="198" text-anchor="middle" font-size="16" font-weight="800" fill="currentColor">' + esc(h.name || 'My hero') + '</text></svg>';
  };
  var COLORS = ['#E53935', '#FB8C00', '#FDD835', '#43A047', '#1E88E5', '#8E24AA', '#EC407A', '#212121'];
  H.render = function () {
    var p = $('#play-hero'), h = T.s.hero, power = T.s.tokens + T.s.treasures.length * 10 + T.s.mysteryTokens.length * 5;
    function sw(key) { return '<div class="swatches" role="group" aria-label="' + key + ' colour">' + COLORS.map(function (c) { return '<button type="button" data-hk="' + key + '" data-hv="' + c + '" style="background:' + c + '" aria-label="' + key + ' ' + c + '" aria-pressed="' + (h[key] === c) + '"></button>'; }).join('') + '</div>'; }
    p.innerHTML = '<div class="screenhead"><h3>🦸 Make my superhero</h3><button type="button" class="howbtn" data-narr="how-hero">🔊 How it works</button></div>' +
      '<div class="hero-wrap"><div id="hero-pic">' + H.svg(h) + '<p class="kid">⚡ Power: ' + power + '</p></div><div>' +
      '<label class="kid">Name <input type="text" id="hero-name" maxlength="20" value="' + esc(h.name) + '"></label>' +
      '<p><b>Suit</b></p>' + sw('body') + '<p><b>Cape</b></p>' + sw('cape') +
      '<div class="btnrow chips"><button type="button" class="big" id="hero-cape" aria-pressed="' + h.capeOn + '">🧣 Cape ' + (h.capeOn ? 'on' : 'off') + '</button></div>' +
      '<p><b>Symbol</b></p><div class="btnrow chips">' + Object.keys(EMBLEMS).map(function (e) { return '<button type="button" class="big" data-emb="' + e + '" aria-pressed="' + (h.emblem === e) + '">' + { star: '⭐', bolt: '⚡', heart: '❤️', leaf: '🍃' }[e] + ' ' + e + '</button>'; }).join('') + '</div>' +
      '</div></div>' +
      '<h3>🎙️ My superhero voice</h3><p class="kid">Record your voice. Then pick a power!</p>' +
      '<div class="btnrow"><button type="button" class="big go" id="hero-rec">⏺ Record my voice</button><button type="button" class="big" id="hero-play">▶️ Hear my hero voice</button></div><div class="meter"><i id="hero-meter"></i></div><p id="hero-msg" aria-live="polite">' + (H.voice ? 'Voice saved.' : 'No voice yet.') + '</p>' +
      '<div class="btnrow chips">' + Object.keys(H.PRESETS).map(function (k) { return '<button type="button" class="big" data-preset="' + k + '" aria-pressed="' + (h.preset === k) + '">' + H.PRESETS[k].label + '</button>'; }).join('') + '</div>' +
      '<label class="kid"><input type="checkbox" id="hero-narr"' + (T.s.heroNarrator ? ' checked' : '') + '> My hero is the narrator</label>' +
      '<details><summary><b>Record narrator lines in my voice</b></summary><p>Read each line (a grown-up can read it first). Lines you record replace the built-in narrator.</p>' +
      H.LINE_KEYS.map(function (l) { return '<div class="btnrow"><button type="button" class="big" data-line="' + l[0] + '">⏺ ' + esc(l[1]) + (H.lines[l[0]] ? ' ✅' : '') + '</button><button type="button" class="small" data-hear="' + l[0] + '">▶️ Hear</button></div>'; }).join('') + '<p id="line-msg" aria-live="polite"></p></details>';
    $('#hero-name').addEventListener('input', function () { h.name = this.value.replace(/[<>]/g, ''); T.save(); $('#hero-pic').firstChild.outerHTML = H.svg(h); });
    p.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.hk) { h[b.dataset.hk] = b.dataset.hv; T.save(); H.render(); }
      else if (b.id === 'hero-cape') { h.capeOn = !h.capeOn; T.save(); H.render(); }
      else if (b.dataset.emb) { h.emblem = b.dataset.emb; T.save(); H.render(); }
      else if (b.dataset.preset) { h.preset = b.dataset.preset; T.save(); H.render(); if (H.voice) H.playPCM(H.voice, h.preset); }
      else if (b.id === 'hero-rec') H.record('voice', $('#hero-msg'), $('#hero-meter'));
      else if (b.id === 'hero-play') { if (H.voice) H.playPCM(H.voice, h.preset); else T.narrate('how-hero'); }
      else if (b.dataset.line) H.record('line-' + b.dataset.line, $('#line-msg')).then(function () { H.render(); });
      else if (b.dataset.hear) { var was = T.s.heroNarrator; T.s.heroNarrator = true; T.narrate(b.dataset.hear).then(function () { T.s.heroNarrator = was; }); }
    };
    $('#hero-narr').addEventListener('change', function () { T.s.heroNarrator = this.checked; T.save(); T.toast(this.checked ? 'Your hero is the narrator!' : 'Built-in narrator'); });
  };
  H.init = function () { H.load(); };
})();
