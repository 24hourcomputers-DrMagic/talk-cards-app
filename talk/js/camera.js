/* Camera pack: movement recognition (pose + hand landmarks), eye gaze pointer, long blink and head tilt switches.
   Uses MediaPipe Tasks Vision bundled locally in camera/ (lazy-loaded and cached for offline use on first enable).
   Only landmark numbers are stored (IndexedDB). Video is shown live only and never saved or sent. */
(function () {
  'use strict';
  var T = window.Talk, $ = T.$, $$ = T.$$, el = T.el, esc = T.esc;
  var C = T.Camera = {};
  var BASE = 'camera/';
  C.status = 'off'; C.samples = []; C.buffer = []; C.want = {};
  var V = null, pose = null, hands = null, face = null, stream = null, raf = null, lastTs = -1;

  function loadScript(src) { return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = function () { rej(new Error('Could not load ' + src)); }; document.head.appendChild(s); }); }
  C.loadPack = function () {
    if (V) return Promise.resolve(V);
    if (T.isFile) return Promise.reject(new Error('Camera features need the app opened from a web address (or installed), not from a file.'));
    C.status = 'loading';
    return loadScript(BASE + 'vision_bundle.js').then(function () { V = window.Vision; return V; });
  };
  var fileset = { wasmLoaderPath: BASE + 'wasm/vision_wasm_internal.js', wasmBinaryPath: BASE + 'wasm/vision_wasm_internal.wasm' };
  function mk(kind) {
    var opts = { baseOptions: { modelAssetPath: BASE + 'models/' + kind + '.task', delegate: 'CPU' }, runningMode: 'VIDEO' };
    if (kind === 'pose_landmarker_lite') return V.PoseLandmarker.createFromOptions(fileset, Object.assign(opts, { numPoses: 1 }));
    if (kind === 'hand_landmarker') return V.HandLandmarker.createFromOptions(fileset, Object.assign(opts, { numHands: 2 }));
    return V.FaceLandmarker.createFromOptions(fileset, Object.assign(opts, { numFaces: 1, outputFaceBlendshapes: true }));
  }
  /* enable 'move' (pose+hands) or 'face' (gaze, blink, tilt) */
  C.enable = function (what) {
    C.want[what] = true;
    return C.loadPack().then(function () {
      var jobs = [];
      if (what === 'move' && !pose) jobs.push(mk('pose_landmarker_lite').then(function (x) { pose = x; }), mk('hand_landmarker').then(function (x) { hands = x; }));
      if (what === 'face' && !face) jobs.push(mk('face_landmarker').then(function (x) { face = x; }));
      return Promise.all(jobs);
    }).then(C.startCamera).then(function () { C.status = 'on'; T.stats.cameraOn = true; return true; })
      .catch(function (e) { C.status = 'error'; C.error = e.message; T.toast('Camera: ' + e.message); console.warn(e); return false; });
  };
  C.disable = function (what) {
    delete C.want[what];
    if (!Object.keys(C.want).length) C.stopCamera();
  };
  C.startCamera = function () {
    if (stream && stream.active) return Promise.resolve();
    return navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false }).then(function (s) {
      stream = s; var v = $('#cam-video'); v.srcObject = s; v.hidden = false; $('#cam-indicator').hidden = false;
      return v.play().then(function () { loop(); });
    });
  };
  C.stopCamera = function () {
    cancelAnimationFrame(raf); raf = null;
    if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null;
    var v = $('#cam-video'); v.srcObject = null; v.hidden = true; $('#cam-indicator').hidden = true; C.status = 'off';
    $$('.preview-video').forEach(function (p) { p.srcObject = null; });
  };

  /* ---------- per-frame processing ---------- */
  var frameNo = 0;
  function loop() {
    raf = requestAnimationFrame(loop);
    var v = $('#cam-video'); if (!v.videoWidth || v.readyState < 2) return;
    var ts = performance.now(); if (ts - lastTs < 60) return; lastTs = ts; frameNo++; // ~15 fps
    try {
      if (C.want.move && pose) {
        var pr = pose.detectForVideo(v, ts), hr = hands.detectForVideo(v, ts);
        C.lastPose = pr; C.lastHands = hr;
        var f = C.features(pr.landmarks && pr.landmarks[0], hr.landmarks || [], hr.handedness || []);
        C.onFeature(f, ts);
        drawOverlay(pr, hr);
      }
      if (C.want.face && face) {
        var fr = face.detectForVideo(v, ts); C.lastFace = fr;
        if (fr.faceLandmarks && fr.faceLandmarks[0]) C.onFace(fr.faceLandmarks[0], fr.faceBlendshapes && fr.faceBlendshapes[0], ts);
      }
    } catch (e) { console.warn(e); }
  }
  function drawOverlay(pr, hr) {
    var cv = $('#mv-canvas'); if (!cv) return; var v = $('#cam-video'); cv.width = v.videoWidth; cv.height = v.videoHeight;
    var g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.fillStyle = '#00E5FF';
    function dots(list) { (list || []).forEach(function (p) { g.beginPath(); g.arc(p.x * cv.width, p.y * cv.height, 4, 0, 7); g.fill(); }); }
    dots(pr.landmarks && pr.landmarks[0] && pr.landmarks[0].slice(0, 25)); g.fillStyle = '#FFEB3B'; (hr.landmarks || []).forEach(dots);
  }

  /* ---------- movement features: torso-centred, shoulder-width scaled positions + hand shapes ---------- */
  var POSE_IDX = [0, 11, 12, 13, 14, 15, 16];
  C.features = function (lm, handList, handed) {
    if (!lm) return null;
    var ls = lm[11], rs = lm[12], cx = (ls.x + rs.x) / 2, cy = (ls.y + rs.y) / 2;
    var sw = Math.max(0.05, Math.hypot(ls.x - rs.x, ls.y - rs.y));
    var f = [];
    POSE_IDX.forEach(function (i) { f.push((lm[i].x - cx) / sw, (lm[i].y - cy) / sw); });
    var hs = [null, null];
    handList.forEach(function (h, k) { var side = handed[k] && handed[k][0] && handed[k][0].categoryName === 'Left' ? 0 : 1; hs[side] = h; });
    hs.forEach(function (h) {
      if (!h) { for (var i = 0; i < 10; i++) f.push(0); return; }
      var w = h[0], size = Math.max(0.02, Math.hypot(h[9].x - w.x, h[9].y - w.y));
      [4, 8, 12, 16, 20].forEach(function (t) { f.push(0.5 * (h[t].x - w.x) / size, 0.5 * (h[t].y - w.y) / size); }); // fingertip shape (subtle gestures)
    });
    return f;
  };
  function withVelocity(frames) {
    return frames.map(function (f, i) { var p = frames[Math.max(0, i - 1)]; return f.concat(f.slice(0, 14).map(function (v, d) { return 2 * (v - p[d]); })); });
  }
  function energy(frames) { // mean pose motion per frame
    if (frames.length < 2) return 0; var e = 0;
    for (var i = 1; i < frames.length; i++) { var d = 0; for (var k = 0; k < 14; k++) d += Math.abs(frames[i][k] - frames[i - 1][k]); e += d; }
    return e / (frames.length - 1);
  }
  function resampleSeq(frames, n) { if (frames.length <= n) return frames; var out = []; for (var i = 0; i < n; i++) out.push(frames[Math.floor(i * frames.length / n)]); return out; }
  /* trim the still parts at the start and end of a 10 s example */
  C.trim = function (frames) {
    var keep = []; frames = frames.filter(Boolean);
    for (var i = 1; i < frames.length; i++) { var d = 0; for (var k = 0; k < 14; k++) d += Math.abs(frames[i][k] - frames[i - 1][k]); keep.push(d); }
    var thr = 0.06, a = keep.findIndex(function (d) { return d > thr; }), b = keep.length - 1 - keep.slice().reverse().findIndex(function (d) { return d > thr; });
    if (a < 0) return null; // no movement
    return frames.slice(Math.max(0, a - 2), Math.min(frames.length, b + 3));
  };
  C.prepare = function (frames) { var t = C.trim(frames); if (!t || t.length < 4) return null; return { seq: withVelocity(resampleSeq(t, 40)), len: t.length }; };

  /* ---------- live recognition over a sliding window ---------- */
  var lastCheck = 0, cooldown = 0;
  C.recognizing = false;
  C.onFeature = function (f, ts) {
    C.buffer.push(f); if (C.buffer.length > 160) C.buffer.shift();
    if (C.recording) C.recording.push(f);
    if (!C.recognizing || C.recording || ts - lastCheck < 500 || ts < cooldown || !C.samples.length) return;
    lastCheck = ts;
    var g = C.recognize(C.buffer); if (g && g.length) { cooldown = ts + 3000; C.report(g); }
  };
  C.recognize = function (buf) {
    var best = {}, live = buf.filter(Boolean); if (live.length < 6) return null;
    C.samples.forEach(function (s) {
      if (live.length < Math.min(150, s.len * 0.8)) return; // wait until the window covers most of the movement
      var win = live.slice(-Math.min(live.length, Math.max(6, s.len)));
      if (energy(win) < 0.05) return; // "no movement" rejection
      var d = T.Sound.dtw(withVelocity(resampleSeq(win, 40)), s.seq, 0.3);
      if (best[s.target] == null || d < best[s.target]) best[s.target] = d;
    });
    var arr = Object.keys(best).map(function (k) { return { target: k, dist: best[k] }; }).sort(function (a, b) { return a.dist - b.dist; });
    if (!arr.length) return null;
    var thr = C.threshold(arr[0].target) * (T.s.moveSensitivity[arr[0].target] || 1);
    C.lastScores = arr;
    if (arr[0].dist > thr) return null;
    var d1 = arr[1] ? arr[1].dist : arr[0].dist * 1.6;
    if (arr[1] && arr[0].dist / d1 > 0.9) { C.ambiguous = (C.ambiguous || 0) + 1; return null; } // too close to call: wait for a clearer window
    arr.forEach(function (g, i) { g.conf = Math.max(0, Math.min(1, (d1 - g.dist) / d1 + (i === 0 ? 0.5 : 0))); });
    return arr.slice(0, 3);
  };
  /* auto threshold from how similar the trainer's own examples are */
  C.threshold = function (target) {
    var ex = C.samples.filter(function (s) { return s.target === target; });
    if (ex.length < 2) return 1.2;
    var ds = []; for (var i = 0; i < ex.length; i++) for (var j = i + 1; j < ex.length; j++) ds.push(T.Sound.dtw(ex[i].seq, ex[j].seq, 0.3));
    var m = ds.reduce(function (a, b) { return a + b; }, 0) / ds.length;
    return Math.max(0.4, m * 1.8);
  };
  C.report = function (g) {
    T.stats.moveMatches = (T.stats.moveMatches || []).concat([g[0].target]);
    T.Sound.showGuesses(g, C.buffer.slice(-80), 'movement');
    var top = T.Board.cards[g[0].target]; if (top) T.say(top.phrase, 'p-' + top.id);
  };
  C.addSample = function (target, frames, source) {
    var p = frames && frames.seq ? frames : C.prepare(frames || []);
    if (!p) return Promise.resolve(null);
    var rec = { target: target, seq: p.seq, len: p.len, source: source || 'trainer', t: Date.now() };
    return T.idbAdd('moves', rec).then(function (id) { rec.id = id; C.samples.push(rec); T.emit('trained', { kind: 'move', target: target }); return rec; });
  };
  C.load = function () { return T.idbAll('moves').then(function (a) { C.samples = a || []; }).catch(function () {}); };
  C.counts = function () { var c = {}; C.samples.forEach(function (s) { c[s.target] = (c[s.target] || 0) + 1; }); return c; };

  /* record one 10-second example with countdown and progress ring */
  C.recordExample = function (target, ui) {
    var secs = T.testMode ? (T.testRecordSecs || 3) : 10;
    var count = 3;
    return new Promise(function (resolve) {
      ui.msg.textContent = 'Get ready… ' + count; T.sfx('tick');
      var cd = setInterval(function () {
        count--; if (count > 0) { ui.msg.textContent = 'Get ready… ' + count; T.sfx('tick'); return; }
        clearInterval(cd); ui.msg.textContent = '⏺ Recording… do the movement'; C.recording = [];
        var t0 = performance.now();
        (function prog() {
          var f = Math.min(1, (performance.now() - t0) / (secs * 1000));
          ui.ring.style.strokeDashoffset = String(339 * (1 - f));
          if (f < 1) return requestAnimationFrame(prog);
          var frames = C.recording; C.recording = null; ui.ring.style.strokeDashoffset = '339';
          var p = C.prepare(frames);
          if (!p) { ui.msg.textContent = 'I saw no movement (or no body in view). Try again.'; return resolve(null); }
          ui.msg.innerHTML = 'Recorded ' + frames.filter(Boolean).length + ' frames. Is this right for <b>' + esc(T.Board.cards[target] ? T.Board.cards[target].label : target) + '</b>? <button type="button" class="big go" data-keep="1">✅ Keep</button> <button type="button" class="big" data-drop="1">❌ Redo</button>';
          ui.msg.onclick = function (e) {
            var b = e.target.closest('button'); if (!b) return; ui.msg.onclick = null;
            if (b.dataset.keep) C.addSample(target, p, 'trainer').then(function (r) { ui.msg.textContent = '✅ Saved. ' + (C.counts()[target]) + ' examples.'; T.sfx('pop'); resolve(r); });
            else { ui.msg.textContent = 'Dropped. Record again when ready.'; resolve(null); }
          };
        })();
      }, T.testMode ? 100 : 1000);
    });
  };

  /* ---------- Grown-ups UI ---------- */
  C.renderTrainer = function (host) {
    if (!host) return;
    var counts = C.counts();
    host.innerHTML = '<p>Pick a card. Record the learner doing their movement for 10 seconds, 3 to 5 times. Only body and hand dots are saved, never the video.</p>' +
      '<p class="demo-note">Camera pack: about 33 MB, loaded the first time you turn it on, then kept for offline use. Works when the app is opened from a web address or installed.</p>' +
      '<label>Card <select id="mv-target">' + T.Sound.targets().filter(function (t) { return !/^num-/.test(t.id); }).map(function (t) { return '<option value="' + t.id + '">' + esc(t.label) + (counts[t.id] ? ' (' + counts[t.id] + ')' : '') + '</option>'; }).join('') + '</select></label>' +
      '<div class="btnrow"><button type="button" class="big" id="mv-cam">📷 Camera ' + (C.status === 'on' ? 'off' : 'on') + '</button><button type="button" class="big go" id="mv-rec">⏺ Record 10 s example</button></div>' +
      '<div class="camwrap"><video class="preview-video" id="mv-preview" playsinline muted></video><canvas id="mv-canvas"></canvas></div>' +
      '<svg class="ring" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" fill="none" stroke="#ddd" stroke-width="10"/><circle id="mv-ring" cx="60" cy="60" r="54" fill="none" stroke="#C62828" stroke-width="10" stroke-dasharray="339" stroke-dashoffset="339" transform="rotate(-90 60 60)"/></svg>' +
      '<p id="mv-msg" aria-live="polite">' + esc(C.status === 'error' ? C.error : '') + '</p>' +
      '<h4>Trained movements</h4><ul>' + Object.keys(counts).map(function (k) { var c = T.Board.cards[k]; var sens = T.s.moveSensitivity[k] || 1; return '<li>' + esc(c ? c.label : k) + ': ' + counts[k] + ' examples <label>Sensitivity <input type="range" min="0.5" max="2" step="0.1" value="' + sens + '" data-sens="' + k + '"></label> <button type="button" class="small" data-mvdel="' + k + '">Delete</button></li>'; }).join('') + '</ul>';
    var pv = $('#mv-preview', host); if (stream) { pv.srcObject = stream; pv.play().catch(function () {}); }
    host.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'mv-cam') { if (C.status === 'on') { C.disable('move'); C.renderTrainer(host); } else { $('#mv-msg', host).textContent = 'Loading the camera pack…'; C.enable('move').then(function () { C.renderTrainer(host); }); } }
      if (b.id === 'mv-rec') {
        var go = function () { C.recordExample($('#mv-target', host).value, { msg: $('#mv-msg', host), ring: $('#mv-ring', host) }).then(function (r) { if (r) setTimeout(function () { var v = $('#mv-target', host).value, m = $('#mv-msg', host).textContent; C.renderTrainer(host); $('#mv-target', host).value = v; $('#mv-msg', host).textContent = m; }, 600); }); };
        if (C.status !== 'on') C.enable('move').then(function (ok) { if (ok) { var pv2 = $('#mv-preview', host); pv2.srcObject = stream; pv2.play().catch(function () {}); go(); } }); else go();
      }
      if (b.dataset.mvdel) { var k = b.dataset.mvdel; Promise.all(C.samples.filter(function (s) { return s.target === k; }).map(function (s) { return T.idbDel('moves', s.id); })).then(function () { C.samples = C.samples.filter(function (s) { return s.target !== k; }); C.renderTrainer(host); }); }
    };
    host.oninput = function (e) { if (e.target.dataset.sens) { T.s.moveSensitivity[e.target.dataset.sens] = parseFloat(e.target.value); T.save(); } };
  };
  /* Talk screen toggle */
  C.toggleMovement = function () {
    var b = $('#move-btn');
    if (C.recognizing) { C.recognizing = false; C.disable('move'); b.setAttribute('aria-pressed', 'false'); T.toast('Movement off'); return Promise.resolve(false); }
    if (!C.samples.length) T.toast('No movements trained yet. Train them in Grown-ups.');
    return C.enable('move').then(function (ok) { if (ok) { C.recognizing = true; b.setAttribute('aria-pressed', 'true'); T.toast('Movement on: the camera is watching for trained movements'); } return ok; });
  };

  /* ---------- eye gaze, blink, head tilt ---------- */
  C.gazeModel = null; var smooth = null, blinkStart = 0, blinkFired = false, tiltState = 0;
  C.faceFeature = function (lm) {
    function rel(iris, a, b, up, lo) { var w = Math.hypot(lm[b].x - lm[a].x, lm[b].y - lm[a].y) || 1e-3; return [(lm[iris].x - lm[a].x) / w, (lm[iris].y - (lm[up].y + lm[lo].y) / 2) / w]; }
    var l = rel(468, 33, 133, 159, 145), r = rel(473, 362, 263, 386, 374);
    return [l[0], l[1], r[0], r[1], lm[1].x, lm[1].y, 1];
  };
  C.onFace = function (lm, bs, ts) {
    var f = C.faceFeature(lm); C.lastFaceFeature = f;
    if (C.calibrating) C.calibrating.push(f);
    if (C.gazeModel && T.s.gaze) {
      var x = dot(C.gazeModel.wx, f), y = dot(C.gazeModel.wy, f);
      smooth = smooth ? [smooth[0] * 0.75 + x * 0.25, smooth[1] * 0.75 + y * 0.25] : [x, y];
      T.Access.gazeAt(Math.max(0, Math.min(innerWidth, smooth[0])), Math.max(0, Math.min(innerHeight, smooth[1])));
    }
    if (bs && T.s.blink) {
      var cat = {}; bs.categories.forEach(function (c) { cat[c.categoryName] = c.score; });
      var closed = (cat.eyeBlinkLeft || 0) > 0.55 && (cat.eyeBlinkRight || 0) > 0.55;
      if (closed) { if (!blinkStart) blinkStart = ts; if (!blinkFired && ts - blinkStart >= T.s.blinkMs) { blinkFired = true; T.stats.blinks = (T.stats.blinks || 0) + 1; T.Access.switchPress('select', 'blink'); } }
      else { blinkStart = 0; blinkFired = false; }
    }
    if (T.s.tilt) {
      var roll = Math.atan2(lm[263].y - lm[33].y, lm[263].x - lm[33].x) * 180 / Math.PI;
      if (tiltState === 0 && Math.abs(roll) > 15) { tiltState = roll > 0 ? 1 : -1; T.stats.tilts = (T.stats.tilts || 0) + 1; T.Access.switchPress(roll > 0 ? 'move' : 'select', 'tilt'); }
      else if (Math.abs(roll) < 7) tiltState = 0;
    }
  };
  function dot(w, f) { var s = 0; for (var i = 0; i < f.length; i++) s += w[i] * f[i]; return s; }
  /* ridge regression: solve (X'X + lI) w = X'y */
  C.fit = function (X, y, lambda) {
    var n = X[0].length, A = [], b = [];
    for (var i = 0; i < n; i++) { A.push(new Array(n).fill(0)); b.push(0); }
    X.forEach(function (row, k) { for (var i = 0; i < n; i++) { b[i] += row[i] * y[k]; for (var j = 0; j < n; j++) A[i][j] += row[i] * row[j]; } });
    for (i = 0; i < n; i++) A[i][i] += lambda || 1e-3;
    for (i = 0; i < n; i++) { var p = i; for (var r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; var t = A[i]; A[i] = A[p]; A[p] = t; var tb = b[i]; b[i] = b[p]; b[p] = tb;
      for (r = i + 1; r < n; r++) { var m = A[r][i] / A[i][i]; for (var c = i; c < n; c++) A[r][c] -= m * A[i][c]; b[r] -= m * b[i]; } }
    var w = new Array(n).fill(0); for (i = n - 1; i >= 0; i--) { var s = b[i]; for (j = i + 1; j < n; j++) s -= A[i][j] * w[j]; w[i] = s / A[i][i]; }
    return w;
  };
  C.calibrateGaze = function (msg) {
    var pts = [[.1, .1], [.5, .1], [.9, .1], [.1, .5], [.5, .5], [.9, .5], [.1, .9], [.5, .9], [.9, .9]], X = [], yx = [], yy = [], i = 0;
    if (msg) msg.textContent = 'Loading the camera…';
    return C.enable('face').then(function (ok) { if (!ok) return false; return new Promise(function (resolve) {
      var dotEl = el('div', { class: 'calib-dot', role: 'img', 'aria-label': 'Look at the red dot' }); document.body.appendChild(dotEl);
      (function next() {
        if (i >= pts.length) { dotEl.remove(); C.calibrating = null;
          if (X.length < 4) { if (msg) msg.textContent = 'I could not see the eyes well. Try more light.'; return resolve(false); }
          C.gazeModel = { wx: C.fit(X, yx, 0.01), wy: C.fit(X, yy, 0.01) }; T.s.gaze = true; T.save(); T.Access.dwellStart();
          if (msg) msg.textContent = '✅ Eye gaze ready. Look at a card and hold your look.'; return resolve(true); }
        var p = pts[i++], px = p[0] * innerWidth, py = p[1] * innerHeight; dotEl.style.left = px + 'px'; dotEl.style.top = py + 'px';
        setTimeout(function () { C.calibrating = []; setTimeout(function () { var got = C.calibrating || []; C.calibrating = null;
          if (got.length) { var avg = got[0].map(function (_, d) { return got.reduce(function (a, g) { return a + g[d]; }, 0) / got.length; }); X.push(avg); yx.push(px); yy.push(py); }
          next(); }, T.testMode ? 300 : 1000); }, T.testMode ? 100 : 600);
      })();
    }); });
  };
  C.init = function () { C.load(); $('#move-btn').addEventListener('click', C.toggleMovement); };
})();
