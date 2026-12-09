/* Access input (switch scanning, dwell / gaze pointer) and the caregiver view (same device + local Wi-Fi pairing). */
(function () {
  'use strict';
  var T = window.Talk, $ = T.$, $$ = T.$$, el = T.el, esc = T.esc;
  var A = T.Access = {};

  /* ================= SWITCH SCANNING ================= */
  var sc = { level: 0, items: [], idx: -1, timer: null, cycles: 0, ctx: null };
  function visible(n) { return n && n.offsetParent !== null && n.getClientRects().length; }
  function openOverlay() { return $$('.overlay').filter(function (o) { return !o.hidden; })[0]; }
  function buildItems() {
    var ov = openOverlay();
    if (ov) return $$('a[href], button', ov).filter(visible);
    if (T.Screens.current !== 'talk') return $$('#main .screen.active button, #main .screen.active a[href], .mainnav button').filter(visible);
    if (sc.level === 0) {
      var cols = $$('#board .col').filter(visible);
      return cols.length ? cols : [];
    }
    if (sc.level === 1) { // rows in the chosen column
      var rows = [], last = null;
      $$('.cardwrap', sc.ctx).filter(visible).forEach(function (w) {
        var top = Math.round(w.getBoundingClientRect().top);
        if (!last || Math.abs(top - last.top) > 8) { last = { top: top, cards: [] }; rows.push(last); }
        last.cards.push(w);
      });
      return rows;
    }
    return sc.ctx.cards.map(function (w) { return w.querySelector('.card'); });
  }
  function nodeOf(item) { return item.cards ? item.cards : [item]; }
  function highlight() {
    $$('.scan-hi').forEach(function (n) { n.classList.remove('scan-hi'); });
    var it = sc.items[sc.idx]; if (!it) return;
    nodeOf(it).forEach(function (n) { n.classList.add('scan-hi'); });
    var first = nodeOf(it)[0]; if (first.scrollIntoView) first.scrollIntoView({ block: 'nearest' });
    if (T.s.scan.sound) T.sfx('tick');
    if (T.s.scan.voice) {
      var label = it.cards ? 'Row ' + (sc.idx + 1) : (it.getAttribute('aria-label') || it.textContent || '').trim().slice(0, 40);
      if (label && window.speechSynthesis) { speechSynthesis.cancel(); T.deviceSpeak(label, { rate: 1.2 }); }
    }
    T.emit('pointing', { label: it.cards ? 'row ' + (sc.idx + 1) : (it.getAttribute('aria-label') || it.textContent || '').trim().slice(0, 40), source: 'switch' });
  }
  A.scanMove = function () {
    if (!sc.items.length || sc.idx >= sc.items.length) { sc.items = buildItems(); sc.idx = -1; }
    if (!sc.items.length) return;
    sc.idx++;
    if (sc.idx >= sc.items.length) { sc.idx = 0; sc.cycles++; if (sc.cycles >= 2 && sc.level > 0 && T.s.scan.mode === 'auto') { A.scanReset(); return; } }
    highlight();
  };
  A.scanSelect = function () {
    var it = sc.items[sc.idx]; if (!it) { A.scanMove(); return; }
    var ov = openOverlay();
    if (ov || T.Screens.current !== 'talk') { $$('.scan-hi').forEach(function (n) { n.classList.remove('scan-hi'); }); it.click(); A.scanReset(); return; }
    if (sc.level === 0) { sc.level = 1; sc.ctx = it; if (it.id) T.Board.showTab(it.id.replace('col-', '')); }
    else if (sc.level === 1) { sc.level = 2; sc.ctx = it; }
    else { var id = it.dataset.id; $$('.scan-hi').forEach(function (n) { n.classList.remove('scan-hi'); }); T.Board.use(id, 'switch'); A.scanReset(); return; }
    sc.items = buildItems(); sc.idx = -1; sc.cycles = 0; A.scanMove();
  };
  A.scanReset = function () { sc.level = 0; sc.ctx = null; sc.items = buildItems(); sc.idx = -1; sc.cycles = 0; $$('.scan-hi').forEach(function (n) { n.classList.remove('scan-hi'); }); };
  A.scanStart = function () {
    A.scanStop(); if (T.s.scan.mode === 'off') return;
    A.scanReset();
    if (T.s.scan.mode === 'auto') sc.timer = setInterval(A.scanMove, Math.max(300, T.s.scan.speed * 1000));
    A.scanning = true; T.toast(T.s.scan.mode === 'auto' ? 'Switch scanning on: press any key or tap to choose' : 'Two switches: Space moves, Enter chooses');
  };
  A.scanStop = function () { clearInterval(sc.timer); sc.timer = null; A.scanning = false; $$('.scan-hi').forEach(function (n) { n.classList.remove('scan-hi'); }); };
  /* A switch press from any source: key, tap, Bluetooth switch (sends a key), blink, head tilt */
  A.switchPress = function (kind, source) {
    T.stats.switch = (T.stats.switch || 0) + 1;
    if (!A.scanning) return false;
    if (T.s.scan.mode === 'two' && kind === 'move') A.scanMove(); else A.scanSelect();
    return true;
  };
  function onKey(e) {
    if (!A.scanning) return;
    if (['Tab', 'Shift', 'Control', 'Alt', 'Meta', 'Escape'].indexOf(e.key) >= 0) return;
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
    e.preventDefault();
    if (T.s.scan.mode === 'two') A.switchPress((e.key === ' ' || e.key === 'ArrowRight' || e.key === '1') ? 'move' : 'select', 'key');
    else A.switchPress('select', 'key');
  }
  function onTapAnywhere(e) {
    if (!A.scanning || T.s.scan.mode !== 'auto') return;
    if (e.target.closest('#gu-access, .mainnav, #caregiver')) return;
    e.preventDefault(); e.stopPropagation(); A.switchPress('select', 'tap'); A._swallow = true;
  }
  function onClickSwallow(e) { if (A._swallow) { A._swallow = false; e.preventDefault(); e.stopPropagation(); } }

  /* ================= DWELL / GAZE POINTER ================= */
  var dw = { target: null, start: 0, cool: 0, raf: null, x: 0, y: 0, active: false };
  function targetAt(x, y) {
    var dot = $('#gaze-dot'); var prev = dot.hidden; dot.hidden = true;
    var n = document.elementFromPoint(x, y); dot.hidden = prev;
    return n && n.closest('button, a[href], [role=tab]');
  }
  A.pointerAt = function (x, y, source) {
    dw.x = x; dw.y = y; dw.source = source || 'pointer';
    var dot = $('#gaze-dot'); dot.hidden = false; dot.style.left = x + 'px'; dot.style.top = y + 'px';
    var t = targetAt(x, y);
    if (t !== dw.target) { dw.target = t; dw.start = performance.now(); if (t) T.emit('pointing', { label: (t.getAttribute('aria-label') || t.textContent || '').trim().slice(0, 40), source: dw.source }); }
  };
  A.gazeAt = function (x, y) { A.pointerAt(x, y, 'gaze'); }; // test + camera hook
  function dwellLoop() {
    dw.raf = requestAnimationFrame(dwellLoop);
    var ring = $('#dwell-ring'), now = performance.now(), need = (T.s.dwell || 1.2) * 1000;
    if (!dw.target || now < dw.cool) { ring.style.strokeDashoffset = 100.5; return; }
    var f = Math.min(1, (now - dw.start) / need); ring.style.strokeDashoffset = 100.5 * (1 - f);
    if (f >= 1) {
      var t = dw.target; dw.cool = now + 900; dw.start = now + 900;
      T.stats.dwell = (T.stats.dwell || 0) + 1;
      if (t.classList.contains('card') && t.dataset.id) T.Board.use(t.dataset.id, dw.source); else t.click();
    }
  }
  A.dwellStart = function () {
    if (dw.active) return; dw.active = true; $('#gaze-dot').hidden = false; dwellLoop();
    document.body.classList.toggle('big-targets', !!T.s.gaze);
    if (T.s.gaze) addPager();
  };
  A.dwellStop = function () { dw.active = false; cancelAnimationFrame(dw.raf); $('#gaze-dot').hidden = true; document.body.classList.remove('big-targets'); var pg = $('#pager'); if (pg) pg.remove(); };
  function addPager() {
    if ($('#pager')) return;
    var pg = el('div', { id: 'pager', style: 'position:fixed;left:.3em;top:40%;z-index:41;display:flex;flex-direction:column;gap:.5em' },
      '<button type="button" class="huge" aria-label="Page up" data-page="-1">▲</button><button type="button" class="huge" aria-label="Page down" data-page="1">▼</button>');
    pg.addEventListener('click', function (e) { var b = e.target.closest('[data-page]'); if (b) window.scrollBy(0, +b.dataset.page * innerHeight * 0.7); });
    document.body.appendChild(pg);
  }
  function onMouseMove(e) { if (dw.active && T.s.choose === 'dwell' && e.pointerType !== 'touch') A.pointerAt(e.clientX, e.clientY, 'dwell'); }

  /* ================= SETTINGS UI ================= */
  A.renderSettings = function (host) {
    var s = T.s;
    host.innerHTML = '<p>Pick how the learner chooses a card. You can change this any time.</p>' +
      '<div class="btnrow chips">' + [['tap', '👆 Tap'], ['switch', '🔘 Switch'], ['dwell', '🖱️ Point and hold'], ['eyes', '👀 Eyes (camera)']].map(function (o) { return '<button type="button" class="big" data-choose="' + o[0] + '" aria-pressed="' + (s.choose === o[0]) + '">' + o[1] + '</button>'; }).join('') + '</div>' +
      '<h4>Switch</h4><label>Scanning <select id="ac-scan"><option value="off">Off</option><option value="auto">One switch: automatic scanning</option><option value="two">Two switches: move + choose</option></select></label>' +
      '<label>Scan speed <input type="range" id="ac-speed" min="0.5" max="4" step="0.1" value="' + s.scan.speed + '"> <output>' + s.scan.speed + ' s</output></label>' +
      '<label><input type="checkbox" id="ac-sound"' + (s.scan.sound ? ' checked' : '') + '> Tick sound for each item</label><label><input type="checkbox" id="ac-voice"' + (s.scan.voice ? ' checked' : '') + '> Say each item</label>' +
      '<p>A switch can be any key, a tap anywhere, a Bluetooth switch (it sends a key), a long blink, or a head tilt (camera).</p>' +
      '<h4>Point and hold / Eyes</h4><label>Hold time <input type="range" id="ac-dwell" min="0.5" max="3" step="0.1" value="' + s.dwell + '"> <output>' + s.dwell + ' s</output></label>' +
      '<div class="btnrow"><button type="button" class="big" id="ac-calib">🎯 Calibrate eyes (camera)</button></div>' +
      '<h4>Blink and head tilt (camera)</h4><label><input type="checkbox" id="ac-blink"' + (s.blink ? ' checked' : '') + '> Long blink = choose</label>' +
      '<label>Long blink length <input type="range" id="ac-blinkms" min="300" max="1500" step="50" value="' + s.blinkMs + '"> <output>' + s.blinkMs + ' ms</output></label>' +
      '<label><input type="checkbox" id="ac-tilt"' + (s.tilt ? ' checked' : '') + '> Head tilt: left = next, right = choose</label>' +
      '<p id="ac-msg" aria-live="polite"></p>';
    $('#ac-scan', host).value = s.scan.mode;
    host.onchange = host.oninput = function (e) {
      var t = e.target;
      if (t.id === 'ac-scan') { s.scan.mode = t.value; A.scanStart(); }
      if (t.id === 'ac-speed') { s.scan.speed = parseFloat(t.value); t.nextElementSibling.textContent = t.value + ' s'; if (A.scanning && e.type === 'change') A.scanStart(); }
      if (t.id === 'ac-sound') s.scan.sound = t.checked; if (t.id === 'ac-voice') s.scan.voice = t.checked;
      if (t.id === 'ac-dwell') { s.dwell = parseFloat(t.value); t.nextElementSibling.textContent = t.value + ' s'; }
      if (t.id === 'ac-blinkms') { s.blinkMs = parseInt(t.value, 10); t.nextElementSibling.textContent = t.value + ' ms'; }
      if (t.id === 'ac-blink') { s.blink = t.checked; if (t.checked && T.Camera) T.Camera.enable('face'); }
      if (t.id === 'ac-tilt') { s.tilt = t.checked; if (t.checked && T.Camera) T.Camera.enable('face'); }
      T.save();
    };
    host.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.choose) { A.setChoose(b.dataset.choose); A.renderSettings(host); }
      if (b.id === 'ac-calib' && T.Camera) T.Camera.calibrateGaze($('#ac-msg', host));
    };
  };
  A.setChoose = function (mode) {
    T.s.choose = mode; T.s.gaze = mode === 'eyes';
    if (mode === 'switch' && T.s.scan.mode === 'off') T.s.scan.mode = 'auto';
    if (mode !== 'switch') T.s.scan.mode = 'off';
    T.save(); A.apply();
    if (mode === 'eyes' && T.Camera) T.Camera.enable('face');
  };
  A.apply = function () {
    if (T.s.scan.mode !== 'off') A.scanStart(); else A.scanStop();
    if (T.s.choose === 'dwell' || T.s.choose === 'eyes') A.dwellStart(); else A.dwellStop();
  };

  /* ================= CAREGIVER VIEW (same device) ================= */
  var cg = { last: null, alert: null, remote: false };
  A.openCaregiver = function (remote) {
    cg.remote = !!remote;
    var p = $('#caregiver'); p.hidden = false; document.body.classList.add('cg-open'); A.renderCaregiver();
  };
  A.closeCaregiver = function () { $('#caregiver').hidden = true; document.body.classList.remove('cg-open'); };
  A.renderCaregiver = function () {
    var p = $('#caregiver'); if (p.hidden) return;
    var l = cg.last, al = cg.alert;
    var log = cg.remote ? (cg.remoteLog || []) : T.s.log;
    p.innerHTML = '<div class="screenhead"><h2>🧑‍🍼 Caregiver view</h2><button type="button" class="small" id="cg-close">✖ Close</button></div>' +
      (cg.remote ? '<p>📶 Paired: ' + (A.rtcState || 'not connected') + '</p>' : '') +
      (al ? '<div class="cg-now alerting" role="alert"><b>🚨 ALERT:</b> ' + esc(al.label) + ' — “' + esc(al.phrase) + '” (' + esc(al.source) + ', ' + new Date(al.t).toLocaleTimeString() + ')<br><button type="button" class="big" id="cg-ack">✅ I am on my way</button></div>' : '') +
      '<div class="cg-now" id="cg-now" aria-live="polite">' + (l ? '<p>The learner is saying:</p><p class="kid">“' + esc(l.phrase) + '”</p><p>Card: <b>' + esc(l.label) + '</b> · by ' + esc(l.source) + '</p>' +
        (l.guesses ? '<p>Top guesses: ' + l.guesses.map(function (g) { return esc(g.label); }).join(', ') + '</p>' : '') : '<p>Waiting for the learner…</p>') +
      (A.pointing ? '<p>👉 Pointing at: <b>' + esc(A.pointing.label) + '</b> (' + esc(A.pointing.source) + ')</p>' : '') + '</div>' +
      '<div class="btnrow"><button type="button" class="big go" id="cg-confirm">✅ Confirm</button><button type="button" class="big" id="cg-correct">✏️ Correct</button><button type="button" class="big" id="cg-speak">🔊 Speak</button></div>' +
      '<div id="cg-pick" hidden><label>Right card: <select id="cg-sel">' + T.Sound.targets().map(function (t) { return '<option value="' + t.id + '">' + esc(t.label) + '</option>'; }).join('') + '</select></label> <button type="button" class="big go" id="cg-pick-ok">Use this</button></div>' +
      '<h3>Recent activity</h3><ul class="cg-log">' + log.slice(0, 30).map(function (i) { return '<li>' + new Date(i.t).toLocaleTimeString() + ' · ' + esc(i.kind) + ': ' + esc(i.text) + (i.source ? ' (' + esc(i.source) + ')' : '') + '</li>'; }).join('') + '</ul>';
  };
  function cgAction(cmd, id) {
    var l = cg.last;
    if (cg.remote) { A.send({ type: 'cmd', cmd: cmd, id: id || (l && l.id) }); T.toast('Sent: ' + cmd); if (cmd === 'speak' && l) T.say(l.phrase, 'p-' + l.id); return; }
    if (cmd === 'speak' && l) T.say(l.phrase, 'p-' + l.id);
    if (cmd === 'confirm' && l) { T.log('confirm', l.phrase, { id: l.id, source: 'caregiver' }); T.say(l.phrase, 'p-' + l.id); var box = $('#guess'); if (box._frames && !box.hidden) T.Sound.confirm(l.id, box._frames, box._source); }
    if (cmd === 'correct' && id) { T.log('correct', id, { source: 'caregiver' }); var box2 = $('#guess'); if (box2._frames && !box2.hidden) T.Sound.confirm(id, box2._frames, box2._source); else if (/^num-/.test(id)) T.Sound.confirm(id); else T.Board.use(id, 'caregiver'); }
    T.stats.cg = (T.stats.cg || []).concat([cmd]);
  }
  function onCaregiverClick(e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.id === 'cg-close') A.closeCaregiver();
    else if (b.id === 'cg-ack') { cg.alert = null; if (cg.remote) A.send({ type: 'ack' }); A.renderCaregiver(); }
    else if (b.id === 'cg-confirm') cgAction('confirm');
    else if (b.id === 'cg-speak') cgAction('speak');
    else if (b.id === 'cg-correct') $('#cg-pick').hidden = false;
    else if (b.id === 'cg-pick-ok') { cgAction('correct', $('#cg-sel').value); $('#cg-pick').hidden = true; }
  }

  /* ================= LOCAL WI-FI PAIRING (WebRTC, no servers, no STUN) ================= */
  var pc = null, dc = null;
  A.rtcState = 'not connected';
  function encode(desc) { return 'TC1.' + btoa(unescape(encodeURIComponent(JSON.stringify({ t: desc.type, s: desc.sdp })))); }
  function decode(code) { code = String(code).trim(); if (code.indexOf('TC1.') !== 0) throw new Error('That code is not a Talk Cards pairing code.'); var o = JSON.parse(decodeURIComponent(escape(atob(code.slice(4))))); return { type: o.t, sdp: o.s }; }
  function gathered(p) { return new Promise(function (res) { if (p.iceGatheringState === 'complete') return res(); var to = setTimeout(res, 3000); p.addEventListener('icegatheringstatechange', function () { if (p.iceGatheringState === 'complete') { clearTimeout(to); res(); } }); }); }
  function setupDC(ch, role) {
    dc = ch;
    dc.onopen = function () { A.rtcState = 'connected'; T.toast('📶 Paired with the ' + (role === 'learner' ? 'caregiver phone' : 'learner device')); A.renderCaregiver(); var m = $('#pair-msg'); if (m) m.textContent = '✅ Connected'; T.emit('paired', role); };
    dc.onclose = function () { A.rtcState = 'not connected'; A.renderCaregiver(); };
    dc.onmessage = function (e) { var m; try { m = JSON.parse(e.data); } catch (x) { return; } A.onMessage(m, role); };
  }
  A.send = function (m) { if (dc && dc.readyState === 'open') { dc.send(JSON.stringify(m)); return true; } return false; };
  function newPC() { pc = new RTCPeerConnection({ iceServers: [] }); pc.onconnectionstatechange = function () { A.rtcState = pc.connectionState; A.renderCaregiver(); }; return pc; }
  /* learner device: make an offer code */
  A.makeOffer = function () {
    newPC(); setupDC(pc.createDataChannel('talk'), 'learner');
    return pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).then(function () { return gathered(pc); }).then(function () { return encode(pc.localDescription); });
  };
  A.acceptAnswer = function (code) { return pc.setRemoteDescription(decode(code)); };
  /* caregiver device: take the offer code, make an answer code */
  A.makeAnswer = function (code) {
    newPC(); pc.ondatachannel = function (e) { setupDC(e.channel, 'caregiver'); };
    return pc.setRemoteDescription(decode(code)).then(function () { return pc.createAnswer(); }).then(function (a) { return pc.setLocalDescription(a); }).then(function () { return gathered(pc); }).then(function () { return encode(pc.localDescription); });
  };
  function qrSVG(text) {
    try { var q = qrcode(0, 'L'); q.addData(text); q.make(); return q.createSvgTag(3, 8); } catch (e) { return '<p>(Code too long for a QR. Copy and paste it instead.)</p>'; }
  }
  A.scanQR = function (target) {
    function go() {
      var v = el('video', { playsinline: '', muted: '', style: 'width:100%;max-width:320px' }), c = document.createElement('canvas'), wrap = $('#' + target + '-scan');
      wrap.innerHTML = ''; wrap.appendChild(v);
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (st) {
        v.srcObject = st; v.play();
        (function tick() {
          if (!v.srcObject) return;
          if (v.videoWidth) { c.width = v.videoWidth; c.height = v.videoHeight; var g = c.getContext('2d'); g.drawImage(v, 0, 0); var r = jsQR(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height);
            if (r && r.data.indexOf('TC1.') === 0) { st.getTracks().forEach(function (t) { t.stop(); }); v.srcObject = null; wrap.innerHTML = '✅ Code scanned'; $('#' + target + '-in').value = r.data; return; } }
          requestAnimationFrame(tick);
        })();
      }).catch(function (e) { wrap.textContent = 'Camera: ' + e.message + '. Paste the code instead.'; });
    }
    if (window.jsQR) go(); else { var s = document.createElement('script'); s.src = 'vendor/jsQR.js'; s.onload = go; document.head.appendChild(s); }
  };
  A.renderPair = function (host) {
    host.innerHTML = '<p><b>Both devices must be on the same local Wi-Fi.</b> No internet and no servers are used. The code is passed by QR or copy-paste.</p>' +
      '<ol><li>On the caregiver phone, open <b>this app with ?mode=caregiver</b> at the end of the address.</li><li>Here, press <b>Make my code</b>. Scan it on the caregiver phone (or copy and paste it).</li><li>The caregiver phone shows an answer code. Paste or scan it here, then press <b>Connect</b>.</li></ol>' +
      '<div class="btnrow"><button type="button" class="big go" id="pair-make">🔳 Make my code</button></div><div id="pair-qr"></div>' +
      '<label>My code (copy this) <textarea id="pair-offer" readonly></textarea></label>' +
      '<label>Answer code from the caregiver phone <textarea id="pair-ans-in"></textarea></label><div id="pair-ans-scan"></div>' +
      '<div class="btnrow"><button type="button" class="big" id="pair-scan">📷 Scan answer code</button><button type="button" class="big go" id="pair-connect">🔗 Connect</button></div><p id="pair-msg" aria-live="polite">' + esc(A.rtcState) + '</p>';
    host.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'pair-make') A.makeOffer().then(function (code) { $('#pair-offer').value = code; $('#pair-qr').innerHTML = '<div class="qr">' + qrSVG(code) + '</div>'; $('#pair-msg').textContent = 'Waiting for the answer code…'; }).catch(function (x) { $('#pair-msg').textContent = 'Pairing problem: ' + x.message; });
      if (b.id === 'pair-scan') A.scanQR('pair-ans');
      if (b.id === 'pair-connect') A.acceptAnswer($('#pair-ans-in').value).then(function () { $('#pair-msg').textContent = 'Connecting…'; }).catch(function (x) { $('#pair-msg').textContent = x.message; });
    };
  };
  /* ?mode=caregiver: the remote caregiver screen */
  A.caregiverMode = function () {
    document.body.classList.add('mode-caregiver');
    var m = $('#main');
    m.innerHTML = '<section class="screen active" aria-label="Caregiver"><h2>🧑‍🍼 Caregiver phone</h2>' +
      '<p><b>Both devices must be on the same local Wi-Fi.</b> No internet is used.</p>' +
      '<ol><li>On the learner\'s device: Grown-ups → Pair a caregiver phone → Make my code.</li><li>Scan or paste that code here, then press Make answer.</li><li>Show the answer code to the learner\'s device.</li></ol>' +
      '<label>Learner\'s code <textarea id="cgm-in" style="width:100%;min-height:5em"></textarea></label><div id="cgm-scan"></div>' +
      '<div class="btnrow"><button type="button" class="big" id="cgm-scanbtn">📷 Scan code</button><button type="button" class="big go" id="cgm-answer">✅ Make answer</button></div>' +
      '<div id="cgm-qr"></div><label>Answer code (copy this) <textarea id="cgm-out" readonly style="width:100%;min-height:5em"></textarea></label>' +
      '<p><button type="button" class="big" id="cgm-notify">🔔 Allow alerts</button></p></section>';
    m.onclick = function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'cgm-scanbtn') A.scanQR('cgm');
      if (b.id === 'cgm-answer') A.makeAnswer($('#cgm-in').value).then(function (code) { $('#cgm-out').value = code; $('#cgm-qr').innerHTML = '<div class="qr">' + qrSVG(code) + '</div>'; }).catch(function (x) { T.toast(x.message); });
      if (b.id === 'cgm-notify' && window.Notification) Notification.requestPermission();
    };
    T.on('paired', function () { A.openCaregiver(true); });
  };
  /* Messages over the data channel */
  A.onMessage = function (m, role) {
    if (role === 'caregiver') { // we are the caregiver phone
      if (m.type === 'attempt') { cg.last = m.data; (cg.remoteLog = cg.remoteLog || []).unshift({ t: Date.now(), kind: 'attempt', text: m.data.phrase, source: m.data.source }); A.renderCaregiver(); }
      if (m.type === 'pointing') { A.pointing = m.data; A.renderCaregiver(); }
      if (m.type === 'alert') {
        cg.alert = m.data; (cg.remoteLog = cg.remoteLog || []).unshift({ t: Date.now(), kind: 'ALERT', text: m.data.phrase, source: m.data.source });
        T.stats.remoteAlerts = (T.stats.remoteAlerts || 0) + 1;
        T.sfx('alarm'); T.flash('alert'); T.vibrate([400, 150, 400, 150, 800]);
        if (window.Notification && Notification.permission === 'granted' && m.notify !== false) { try { new Notification('Talk Cards alert', { body: m.data.label + ': ' + m.data.phrase, requireInteraction: true }); } catch (x) {} }
        A.renderCaregiver();
      }
    } else { // we are the learner device: commands from the caregiver phone
      if (m.type === 'cmd') { T.stats.remoteCmds = (T.stats.remoteCmds || []).concat([m.cmd]); cg.last = cg.last || null; cgAction.call(null, m.cmd, m.id); }
      if (m.type === 'ack') T.toast('🧑‍🍼 Your helper is on the way!');
    }
  };

  A.init = function () {
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('pointerdown', onTapAnywhere, true);
    document.addEventListener('click', onClickSwallow, true);
    document.addEventListener('pointermove', onMouseMove);
    $('#caregiver').addEventListener('click', onCaregiverClick);
    T.on('attempt', function (a) { cg.last = a; A.pointing = null; A.renderCaregiver(); A.send({ type: 'attempt', data: a }); });
    T.on('pointing', function (p) { A.pointing = p; A.send({ type: 'pointing', data: p }); var n = $('#cg-now'); if (n && !cg.remote) A.renderCaregiver(); });
    T.on('alert', function (a) { cg.alert = a; A.renderCaregiver(); if (T.s.alerts.remote) A.send({ type: 'alert', data: a, notify: T.s.alerts.notify }); });
    T.on('log', function () { if (!cg.remote) A.renderCaregiver(); });
    A.apply();
  };
})();
