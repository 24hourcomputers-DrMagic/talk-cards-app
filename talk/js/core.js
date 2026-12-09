/* Talk Cards core: settings store, IndexedDB, event bus, audio (MP3 + device voice), captions, sound effects, alerts.
   Classic script, no network calls. Everything stays on this device. */
(function () {
  'use strict';
  var T = window.Talk = window.Talk || {};
  var LS_KEY = 'talkcards.v1';
  var DEFAULTS = {
    firstRunDone: false, welcomeSeen: false, user: 'child', choose: 'tap', voice: 'child', hearing: 'hearing',
    theme: 'auto', calm: false, largeText: false, highContrast: false, warm: false, simpleMenus: false,
    textSize: 1, speechRate: 1, captions: true, captionSize: 1.2, pan: false, haptics: true, age: 'child',
    zoom: 1, momNumber: '+1-555-0100', momName: 'Mom', pin: '1234', friends: [], usedCards: {}, happyUses: 0,
    badges: {}, tokens: 0, treasures: [], missions: {}, mysteryTokens: [], lastEmergencyAt: 0,
    alerts: { sound: true, flash: true, vibrate: true, remote: true, notify: true, trainingQuiet: false },
    alertCards: { pain: true, help: true, doctor: true, call911: true, other: true },
    scan: { mode: 'off', speed: 1.5, sound: true, voice: false }, dwell: 1.2, gaze: false, blink: false, tilt: false, blinkMs: 600,
    heroNarrator: false, hero: { name: '', body: '#1E88E5', cape: '#E53935', capeOn: true, emblem: 'star', preset: 'mighty' },
    moveSensitivity: {}, soundThreshold: 1.0, log: []
  };
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function load() {
    var s = clone(DEFAULTS);
    try { var raw = localStorage.getItem(LS_KEY); if (raw) { var o = JSON.parse(raw); for (var k in o) s[k] = o[k]; } } catch (e) {}
    ['alerts', 'alertCards', 'scan', 'hero'].forEach(function (k) { var d = clone(DEFAULTS[k]); for (var j in s[k]) d[j] = s[k][j]; s[k] = d; });
    return s;
  }
  T.s = load();
  T.save = function () { try { localStorage.setItem(LS_KEY, JSON.stringify(T.s)); } catch (e) {} };
  T.resetAll = function () { localStorage.removeItem(LS_KEY); T.s = load(); };

  /* ---------- tiny helpers ---------- */
  T.$ = function (sel, root) { return (root || document).querySelector(sel); };
  T.$$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  T.el = function (tag, attrs, html) {
    var e = document.createElement(tag);
    if (attrs) for (var k in attrs) { if (k === 'class') e.className = attrs[k]; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]); else e.setAttribute(k, attrs[k]); }
    if (html != null) e.innerHTML = html;
    return e;
  };
  T.esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  T.isFile = location.protocol === 'file:';
  T.reducedMotion = function () { return T.s.calm || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); };

  /* ---------- event bus ---------- */
  var handlers = {};
  T.on = function (ev, fn) { (handlers[ev] = handlers[ev] || []).push(fn); };
  T.emit = function (ev, data) { (handlers[ev] || []).forEach(function (fn) { try { fn(data); } catch (e) { console.error(e); } }); };

  /* ---------- activity log (local only) ---------- */
  T.log = function (kind, text, extra) {
    var item = { t: Date.now(), kind: kind, text: text };
    if (extra) for (var k in extra) item[k] = extra[k];
    T.s.log.unshift(item); if (T.s.log.length > 300) T.s.log.length = 300; T.save();
    T.emit('log', item);
  };

  /* ---------- IndexedDB (sound samples, movement samples, hero recordings) ---------- */
  var dbp = null;
  T.db = function () {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) return rej(new Error('No IndexedDB'));
      var r = indexedDB.open('talkcards', 2);
      r.onupgradeneeded = function () {
        var db = r.result;
        ['sounds', 'moves', 'hero'].forEach(function (n) { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: 'id', autoIncrement: true }); });
      };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { rej(r.error); };
    });
    return dbp;
  };
  function tx(store, mode, fn) {
    return T.db().then(function (db) { return new Promise(function (res, rej) {
      var t = db.transaction(store, mode), st = t.objectStore(store), out = fn(st);
      t.oncomplete = function () { res(out && out.result !== undefined ? out.result : out); }; t.onerror = function () { rej(t.error); };
    }); });
  }
  T.idbAdd = function (store, obj) { return tx(store, 'readwrite', function (st) { return st.add(obj); }); };
  T.idbPut = function (store, obj) { return tx(store, 'readwrite', function (st) { return st.put(obj); }); };
  T.idbAll = function (store) { return tx(store, 'readonly', function (st) { return st.getAll(); }); };
  T.idbDel = function (store, id) { return tx(store, 'readwrite', function (st) { return st.delete(id); }); };
  T.idbClear = function (store) { return tx(store, 'readwrite', function (st) { return st.clear(); }); };

  /* ---------- WebAudio context + effects ---------- */
  var ac = null;
  T.ac = function () {
    if (!ac) { var C = window.AudioContext || window.webkitAudioContext; if (C) ac = new C(); }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  };
  T.stats = { sfx: {}, played: [], spoke: [] }; // used by tests and the caregiver panel
  function panNode(ctx, pan) {
    if (!T.s.pan || pan == null || !ctx.createStereoPanner) return null;
    var p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); return p;
  }
  function tone(ctx, out, freq, start, dur, type, vol) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, start); g.gain.exponentialRampToValueAtTime(vol || 0.25, start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    o.connect(g); g.connect(out); o.start(start); o.stop(start + dur + 0.05);
  }
  /* Effect sounds. Calm mode mutes them (alarms are not effects, they follow alert settings). */
  T.sfx = function (name, pan) {
    T.stats.sfx[name] = (T.stats.sfx[name] || 0) + 1;
    if (T.s.calm && name !== 'alarm') return false;
    if (T.s.hearing === 'flash' && name !== 'alarm') return false;
    var ctx = T.ac(); if (!ctx) return false;
    var now = ctx.currentTime + 0.01, out = ctx.createGain(); out.gain.value = 0.9;
    var p = panNode(ctx, pan); if (p) { out.connect(p); p.connect(ctx.destination); } else out.connect(ctx.destination);
    if (name === 'chime') { // C-E-G arpeggio then the full chord, about 0.6 s
      [523.25, 659.25, 783.99].forEach(function (f, i) { tone(ctx, out, f, now + i * 0.1, 0.25, 'triangle', 0.22); });
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f) { tone(ctx, out, f, now + 0.32, 0.32, 'sine', 0.13); });
    } else if (name === 'whoosh') { // soft filtered noise sweep
      var len = Math.floor(ctx.sampleRate * 0.28), buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin(Math.PI * i / len);
      var src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      src.buffer = buf; f.type = 'bandpass'; f.Q.value = 1.2; f.frequency.setValueAtTime(400, now); f.frequency.exponentialRampToValueAtTime(2400, now + 0.25);
      g.gain.value = 0.35; src.connect(f); f.connect(g); g.connect(out); src.start(now);
    } else if (name === 'pop') { tone(ctx, out, 660, now, 0.09, 'sine', 0.2); tone(ctx, out, 990, now + 0.04, 0.08, 'sine', 0.12); }
    else if (name === 'tick') { tone(ctx, out, 1200, now, 0.04, 'square', 0.06); }
    else if (name === 'yay') { [659, 784, 988, 1319].forEach(function (f, i) { tone(ctx, out, f, now + i * 0.08, 0.2, 'triangle', 0.18); }); }
    else if (name === 'alarm') { // loud two-tone siren, 1.6 s
      for (var k = 0; k < 4; k++) { tone(ctx, out, 960, now + k * 0.4, 0.2, 'square', 0.35); tone(ctx, out, 640, now + k * 0.4 + 0.2, 0.2, 'square', 0.35); }
    }
    return true;
  };
  T.vibrate = function (pattern) {
    if (!T.s.haptics && T.s.hearing === 'hearing') return false;
    T.stats.vibrate = (T.stats.vibrate || 0) + 1;
    try { return navigator.vibrate ? navigator.vibrate(pattern) : false; } catch (e) { return false; }
  };
  /* Visual signal: flashing edges + pulsing icon (hearing layer) */
  T.flash = function (kind) {
    T.stats.flash = (T.stats.flash || 0) + 1;
    var f = T.$('#flash'); if (!f) return;
    f.className = 'flash on ' + (kind || '');
    clearTimeout(T._flashT); T._flashT = setTimeout(function () { f.className = 'flash'; }, T.reducedMotion() ? 1500 : 2400);
  };
  /* A notification for hearing-impaired users: visual + vibration instead of sound */
  T.notify = function (text, kind) {
    var visual = T.s.hearing !== 'hearing';
    if (visual) { T.flash(kind || 'info'); if (T.s.hearing !== 'captions') T.vibrate([80, 60, 80]); }
    T.toast(text);
  };
  T.toast = function (text) {
    var t = T.$('#toast'); if (!t) return;
    t.textContent = text; t.classList.add('show');
    clearTimeout(T._toastT); T._toastT = setTimeout(function () { t.classList.remove('show'); }, 3200);
  };

  /* ---------- captions (every spoken line is shown as text) ---------- */
  T.caption = function (text, who) {
    T.stats.captions = (T.stats.captions || 0) + 1;
    var c = T.$('#captions'); if (!c) return;
    T.lastCaption = text;
    if (!T.s.captions || !text) { c.classList.remove('show'); return; }
    c.innerHTML = (who ? '<span class="who">' + T.esc(who) + ':</span> ' : '') + T.esc(text);
    c.classList.add('show');
    clearTimeout(T._capT);
    T._capT = setTimeout(function () { c.classList.remove('show'); }, Math.max(3000, text.length * 80));
  };

  /* ---------- speech: pre-generated MP3 first (works offline), then the device voice ---------- */
  var player = new Audio(); player.preload = 'auto';
  T.player = player;
  var queue = [], heroFx = null;
  T.audioUrl = function (key) { return 'audio/' + key + '.mp3'; };
  T.hasAudio = function (key) { return !!(window.TALK_AUDIO && TALK_AUDIO.files[key] != null); };
  T.stop = function () { queue = []; try { player.pause(); } catch (e) {} if (window.speechSynthesis) speechSynthesis.cancel(); };
  T.deviceSpeak = function (text, opts) {
    opts = opts || {};
    T.stats.spoke.push(text);
    if (!window.speechSynthesis || !window.SpeechSynthesisUtterance) { if (opts.onend) setTimeout(opts.onend, 300); return false; }
    var u = new SpeechSynthesisUtterance(text);
    u.rate = (opts.rate || T.s.speechRate || 1) * (T.s.warm && T.s.simpleMenus ? 0.9 : 1);
    if (T.s.voice === 'adult') u.pitch = 1; else if (T.s.voice === 'child') u.pitch = 1.3;
    u.onend = opts.onend || null; u.onerror = opts.onend || null;
    speechSynthesis.speak(u); return true;
  };
  /* Play an MP3 key. Returns a promise that resolves when done. */
  T.play = function (key, opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      var text = opts.caption != null ? opts.caption : (window.TALK_TEXT && TALK_TEXT.narr[key]) || '';
      if (text) T.caption(text, opts.who);
      var useDevice = T.s.voice === 'device' && opts.phrase;
      if (!T.hasAudio(key) || useDevice) {
        if (text) T.deviceSpeak(text, { onend: resolve }); else resolve();
        return;
      }
      T.stats.played.push(key);
      T.lastSpoken = { keys: [key], text: text };
      try { player.pause(); } catch (e) {}
      player.src = T.audioUrl(key);
      player.playbackRate = Math.max(0.6, Math.min(1.6, T.s.speechRate || 1));
      if (T.Hero && T.s.heroNarrator && opts.narration) { T.Hero.applyToPlayer(player); }
      else if (T.Hero) T.Hero.clearPlayer(player);
      var done = function () { player.onended = player.onerror = null; resolve(); };
      player.onended = done;
      player.onerror = function () { player.onerror = null; if (text) T.deviceSpeak(text, { onend: resolve }); else resolve(); };
      var p = player.play();
      if (p && p.catch) p.catch(function () { if (text) T.deviceSpeak(text, { onend: resolve }); else resolve(); });
    });
  };
  /* Play a list of keys one after another (number reader). */
  T.playSeq = function (keys, caption) {
    if (caption) T.caption(caption);
    T.lastSpoken = { keys: keys.slice(), text: caption || '' };
    var i = 0, my = (T._seqId = (T._seqId || 0) + 1);
    return new Promise(function (resolve) {
      (function next() {
        if (my !== T._seqId) return resolve(); // a newer sequence took over
        if (i >= keys.length) return resolve();
        T.play(keys[i++], { caption: caption || '' }).then(next);
      })();
    });
  };
  /* Narration: a kid's recorded superhero line replaces the default MP3 when set. */
  T.narrate = function (key) {
    if (T.Hero && T.s.heroNarrator && T.Hero.hasLine(key)) return T.Hero.playLine(key);
    return T.play(key, { narration: true, who: T.s.heroNarrator && T.s.hero.name ? T.s.hero.name : 'Narrator' });
  };
  /* Speak a phrase (card). MP3 if we have one, otherwise device voice. */
  T.say = function (text, key) {
    if (key && T.hasAudio(key)) return T.play(key, { caption: text, phrase: true });
    T.caption(text); T.lastSpoken = { keys: [], text: text };
    return new Promise(function (res) { if (!T.deviceSpeak(text, { onend: res })) res(); });
  };
})();

/* Hearing layer: "Say it again" replays the last spoken phrase or narration (captions stay on screen). */
(function () {
  var T = window.Talk;
  function init() {
    var btn = T.$('#cap-replay'); if (!btn) return;
    btn.addEventListener('click', function () {
      var l = T.lastSpoken; if (!l) return;
      T.stats.replays = (T.stats.replays || 0) + 1;
      if (l.keys.length > 1) T.playSeq(l.keys, l.text); else if (l.keys.length === 1) T.play(l.keys[0], { caption: l.text || null }); else T.say(l.text);
    });
    var cap = T.$('#captions');
    new MutationObserver(function () {
      if (cap.classList.contains('show') && T.lastSpoken) { btn.hidden = false; clearTimeout(btn._t); btn._t = setTimeout(function () { btn.hidden = true; }, Math.max(6000, cap.textContent.length * 120)); }
    }).observe(cap, { attributes: true, childList: true, characterData: true, subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
