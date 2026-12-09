/* Screens: navigation, welcome, first-run setup, video-style player (welcome + tour), lessons, Learn, rewards, Help, Grown-ups. */
(function () {
  'use strict';
  var T = window.Talk, $ = T.$, $$ = T.$$, el = T.el, esc = T.esc;
  var S = T.Screens = {};

  /* ---------- navigation ---------- */
  S.current = 'talk';
  S.show = function (name) {
    if (name === 'grownups' && !S.unlocked) { S.requirePin('Grown-ups', function () { S.show('grownups'); }); return; }
    S.current = name;
    $$('.screen').forEach(function (s) { var on = s.id === 'screen-' + name; s.hidden = !on; s.classList.toggle('active', on); });
    $$('.navbtn').forEach(function (b) { if (b.dataset.screen === name) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (name === 'grownups') S.renderGrownups();
    if (name === 'play') S.showPlay(S.playTab || 'dino');
    if (name === 'help') S.renderGuide();
    T.emit('screen', name);
    window.scrollTo(0, 0);
    if (S.flushRewards) setTimeout(S.flushRewards, 400);
  };

  /* ---------- PIN ---------- */
  S.unlocked = false;
  S.requirePin = function (title, ok) {
    if (S.unlocked) { ok(); return; }
    var d = $('#pin'); $('#pin-title').textContent = 'Grown-ups only: ' + title; $('#pin-in').value = ''; $('#pin-msg').textContent = '';
    d.hidden = false; setTimeout(function () { $('#pin-in').focus(); }, 30);
    S._pinOk = ok;
  };
  function pinSubmit() {
    if ($('#pin-in').value === String(T.s.pin)) { S.unlocked = true; $('#pin').hidden = true; var f = S._pinOk; S._pinOk = null; if (f) f(); }
    else { $('#pin-msg').textContent = 'That PIN is not right. Try again.'; }
  }

  /* ---------- appearance ---------- */
  S.applyAppearance = function () {
    var s = T.s, root = document.documentElement, b = document.body;
    var dark = s.theme === 'dark' || (s.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    root.setAttribute('data-theme', dark ? 'dark' : 'light');
    b.classList.toggle('calm', !!s.calm); b.classList.toggle('large', !!s.largeText); b.classList.toggle('hc', !!s.highContrast); b.classList.toggle('warm', !!s.warm);
    root.style.setProperty('--ts', (s.largeText ? 1.3 : 1) * (s.textSize || 1));
    root.style.setProperty('--cap', s.captionSize || 1.2);
    $('#theme-btn').setAttribute('aria-pressed', dark ? 'true' : 'false'); $('#theme-btn').textContent = dark ? '☀️' : '🌙';
    $('#calm-btn').setAttribute('aria-pressed', s.calm ? 'true' : 'false');
    $('#large-btn').setAttribute('aria-pressed', s.largeText ? 'true' : 'false');
  };

  /* ---------- welcome + first run ---------- */
  S.showWelcome = function () { $('#welcome').hidden = false; setTimeout(function () { $('#welcome-start').focus(); }, 30); };
  S.startFromWelcome = function () {
    $('#welcome').hidden = true; T.ac();
    if (!T.s.welcomeSeen) { T.s.welcomeSeen = true; T.save(); S.playVideo('welcome', function () { if (!T.s.firstRunDone) S.setup(0); else T.narrate('welcome'); }); }
    else if (!T.s.firstRunDone) S.setup(0);
    else T.narrate('welcome');
  };
  var SETUP = [
    { q: 'Who is using the app?', key: 'user', opts: [['child', '🧒 A child'], ['adult', '🧑 A teen or adult'], ['elder', '👵 An older adult']] },
    { q: 'How do you choose?', key: 'choose', opts: [['tap', '👆 Tap'], ['sound', '🎤 Sound'], ['eyes', '👀 Eyes'], ['switch', '🔘 Switch']] },
    { q: 'Which voice?', key: 'voice', opts: [['child', '🧒 Child voice'], ['adult', '🧑 Grown-up voice'], ['device', '📱 Phone voice']] },
    { q: 'Hearing: how should the app tell you things?', key: 'hearing', opts: [['hearing', '🔊 Sound and words'], ['captions', '💬 Words on screen only'], ['vibrate', '📳 Words + buzz'], ['flash', '⚡ Flash only']] }
  ];
  S.setup = function (i) {
    var d = $('#setup'), body = $('#setup-body');
    if (i === 0) T.play('setup');
    if (i >= SETUP.length) { d.hidden = true; T.s.firstRunDone = true; S.applyUser(); T.save(); S.applyAppearance(); T.narrate('welcome'); return; }
    var q = SETUP[i];
    body.innerHTML = '<p class="progress">Question ' + (i + 1) + ' of ' + SETUP.length + '</p><p class="kid">' + esc(q.q) + '</p><div class="opts">' +
      q.opts.map(function (o) { return '<button type="button" class="big" data-v="' + o[0] + '">' + esc(o[1]) + '</button>'; }).join('') + '</div>' +
      '<div class="btnrow"><button type="button" class="small" data-skip="1">Skip</button></div>';
    d.hidden = false;
    $$('button[data-v]', body).forEach(function (b) { b.addEventListener('click', function () { T.s[q.key] = b.dataset.v; T.save(); S.setup(i + 1); }); });
    $('button[data-skip]', body).addEventListener('click', function () { S.setup(i + 1); });
    setTimeout(function () { var f = $('button[data-v]', body); if (f) f.focus(); }, 30);
  };
  S.applyUser = function () {
    var s = T.s;
    if (s.user === 'elder') { s.largeText = true; s.warm = true; s.simpleMenus = true; s.speechRate = 0.85; s.zoom = Math.max(s.zoom, 1.3); s.age = 'adult'; }
    if (s.user === 'adult') s.age = 'adult';
    if (s.choose === 'switch') s.scan.mode = 'auto';
    if (s.choose === 'eyes') { s.gaze = true; }
    if (s.hearing === 'captions' || s.hearing === 'vibrate' || s.hearing === 'flash') { s.captions = true; s.alerts.flash = true; s.alerts.vibrate = s.hearing !== 'captions'; }
    if (T.Board) T.Board.setZoom(s.zoom);
  };

  /* ---------- video-style player: animated scenes + narration MP3 + captions ---------- */
  var SCENES = {
    confetti: '🎉🎊⭐', phone: '📱💬', people: '🧒🧑‍🦽👵', kicker: '🦸✨📣', inputs: '👆🎤🙋👀', speak: '🗣️💬', offline: '📴🔒', brand: '🏆💛', world: '🌍💡', start: '🚀👍'
  };
  var pl = { list: [], idx: 0, cb: null, audio: null };
  function stageShow(emojis, text) {
    var st = $('#stage'); st.innerHTML = '';
    Array.from(emojis).filter(function (ch) { return ch.trim(); });
    var parts = (emojis.match(/(\p{Extended_Pictographic}(\u200D\p{Extended_Pictographic}|\uFE0F|[\u{1F3FB}-\u{1F3FF}])*)|[0-9]\uFE0F?\u20E3/gu) || [emojis]);
    parts.forEach(function (p) { st.appendChild(el('span', { class: 's' }, p)); });
    if (text) st.appendChild(el('div', { class: 'scene-text' }, esc(text)));
  }
  S.playVideo = function (which, cb) {
    var A = window.TALK_AUDIO, X = window.TALK_TEXT;
    pl.cb = cb || null; pl.list = [];
    if (which === 'welcome') {
      pl.title = 'Welcome'; pl.list = [{ key: 'welcome-video', title: 'Welcome', caps: A.captions['welcome-video'], scenes: X.welcomeVideo.map(function (v) { return SCENES[v[1]] || '⭐'; }) }];
    } else {
      pl.title = 'Full tour';
      X.tour.forEach(function (ch) { pl.list.push({ key: 'tour-' + ch[0], title: ch[1], caps: A.captions['tour-' + ch[0]], scenes: null, emoji: ch[2] }); });
    }
    $('#player-title').textContent = pl.title;
    var chs = $('#chapters'); chs.innerHTML = '';
    if (pl.list.length > 1) pl.list.forEach(function (c, i) { chs.appendChild(el('button', { type: 'button', 'data-ch': i }, (i + 1) + '. ' + esc(c.title))); });
    $('#player').hidden = false;
    S.playChapter(typeof which === 'number' ? which : 0);
    setTimeout(function () { $('#pl-play').focus(); }, 30);
  };
  S.playChapter = function (i) {
    pl.idx = i; var ch = pl.list[i]; if (!ch) return S.closeVideo(true);
    $$('#chapters button').forEach(function (b) { b.setAttribute('aria-current', +b.dataset.ch === i ? 'true' : 'false'); });
    var a = T.player; T.stop();
    var lastCap = -1;
    function onTime() {
      var t = a.currentTime, k = 0;
      for (var j = 0; j < ch.caps.length; j++) if (t >= ch.caps[j][0]) k = j;
      if (k !== lastCap) {
        lastCap = k; var text = ch.caps[k][1];
        $('#player-cap').textContent = text; T.caption(text, 'Narrator');
        stageShow(ch.scenes ? ch.scenes[k] : ch.emoji, ch.scenes ? '' : ch.title);
      }
    }
    a.ontimeupdate = onTime;
    $('#player-cap').textContent = ch.caps[0][1];
    stageShow(ch.scenes ? ch.scenes[0] : ch.emoji, ch.scenes ? '' : ch.title);
    T.play(ch.key, { caption: ch.caps[0][1], narration: true, who: 'Narrator' }).then(function () {
      a.ontimeupdate = null;
      if ($('#player').hidden || pl.idx !== i) return;
      T.stats.chaptersDone = (T.stats.chaptersDone || 0) + 1;
      if (i + 1 < pl.list.length) S.playChapter(i + 1); else S.closeVideo(true);
    });
    $('#pl-play').textContent = '⏸ Pause';
  };
  S.closeVideo = function (finished) {
    T.player.ontimeupdate = null; T.stop(); $('#player').hidden = true;
    var cb = pl.cb; pl.cb = null; if (cb) cb(finished);
  };

  /* ---------- caregiver lessons: one step per screen, waits for Next ---------- */
  var ls = { li: 0, si: 0 };
  S.openLessons = function (li) { ls.li = li || 0; ls.si = -1; $('#lesson').hidden = false; S.lessonStep(); };
  S.lessonStep = function () {
    var L = TALK_TEXT.lessons, lesson = L[ls.li];
    var total = lesson[1].length;
    if (ls.si < 0) { // title screen for the lesson
      $('#lesson-title').textContent = 'Lesson ' + (ls.li + 1) + ' of ' + L.length + ': ' + lesson[0];
      $('#lesson-progress').textContent = 'Start';
      $('#lesson-pic').textContent = '📘'; $('#lesson-text').textContent = lesson[0];
      T.play('lesson-' + ls.li + '-title', { caption: 'Lesson: ' + lesson[0] });
      return;
    }
    var st = lesson[1][ls.si];
    $('#lesson-title').textContent = 'Lesson ' + (ls.li + 1) + ': ' + lesson[0];
    $('#lesson-progress').textContent = 'Step ' + (ls.si + 1) + ' of ' + total;
    $('#lesson-pic').textContent = st[0]; $('#lesson-text').textContent = st[1];
    T.stats.lessonStep = (ls.li + 1) + '.' + (ls.si + 1);
    T.play('lesson-' + ls.li + '-' + ls.si, { caption: st[1], narration: true });
  };
  S.lessonNext = function () {
    var L = TALK_TEXT.lessons;
    if (ls.si + 1 < L[ls.li][1].length) ls.si++;
    else if (ls.li + 1 < L.length) { ls.li++; ls.si = -1; }
    else { $('#lesson').hidden = true; T.stop(); T.toast('All lessons done. Well done!'); return; }
    S.lessonStep();
  };
  S.lessonBack = function () { if (ls.si >= 0) ls.si--; else if (ls.li > 0) { ls.li--; ls.si = TALK_TEXT.lessons[ls.li][1].length - 1; } S.lessonStep(); };

  /* ---------- Learn: color mixing ---------- */
  var MIX = { 'blue+yellow': ['green', '#2E9D3A', 'mix-bluyel'], 'red+yellow': ['orange', '#FB8C00', 'mix-redyel'], 'blue+red': ['purple', '#8E24AA', 'mix-redblu'] };
  var COLORS = { red: '#E53935', yellow: '#FFD600', blue: '#1E63D6' };
  var mixSel = [];
  S.mixTouch = function (color) {
    var b = $('.blob[data-color="' + color + '"]'); b.classList.add('sel');
    T.play('col-' + color);
    mixSel.push(color);
    if (mixSel.length === 1) return;
    var pair = mixSel.slice().sort().join('+'); var a = mixSel[0], c2 = mixSel[1]; mixSel = [];
    $('#mix-plus').classList.add('show');
    T.sfx('chime'); T.stats.mixes = (T.stats.mixes || 0) + 1;
    var res = MIX[pair] || [a, COLORS[a], null];
    var blend = $('#mix-blend');
    blend.innerHTML = '<span>' + esc(a) + ' + ' + esc(c2) + ' =</span><span class="swirl" style="background:conic-gradient(' + COLORS[a] + ',' + COLORS[c2] + ',' + res[1] + ',' + COLORS[a] + ')"></span><b>' + esc(res[0]) + '!</b>';
    setTimeout(function () {
      blend.querySelector('.swirl').style.background = res[1];
      var m = el('span', { class: 'made', style: 'background:' + res[1], title: res[0], 'aria-label': res[0] });
      $('#mix-box').appendChild(m);
      $$('.blob').forEach(function (x) { x.classList.remove('sel'); }); $('#mix-plus').classList.remove('show');
      if (res[2]) T.play(res[2]); else T.caption('A bigger, brighter ' + res[0] + '!');
      T.emit('mission', 'mix');
    }, T.reducedMotion() ? 50 : 1000);
  };
  /* numbers */
  S.renderNumbers = function () {
    var g = $('#numgrid'); g.innerHTML = '';
    for (var i = 1; i <= 20; i++) {
      var w = TalkNumbers.numberToWords(i).words;
      g.appendChild(el('button', { type: 'button', 'data-num': i, 'aria-label': w }, String(i)));
    }
  };
  S.readNumber = function (v) {
    var out = $('#numout');
    try {
      var r = TalkNumbers.numberToWords(v);
      out.textContent = r.words;
      var keys = TalkNumbers.wordAudioKeys(r.tokens);
      var ok = keys.every(T.hasAudio);
      if (ok && T.s.voice !== 'device') T.playSeq(keys, r.words); else T.say(r.words);
      T.emit('mission', 'number');
      return r.words;
    } catch (e) { out.textContent = e.message; T.caption(e.message); return null; }
  };

  /* ---------- rewards: badges, tokens, missions, treasures, mystery tokens ---------- */
  var MISSIONS = [
    { id: 'happy3', text: 'Use 3 Happy Times cards', goal: 3, ev: 'happy' },
    { id: 'cards5', text: 'Use 5 different cards', goal: 5, ev: 'distinct' },
    { id: 'mix1', text: 'Mix two colors', goal: 1, ev: 'mix' },
    { id: 'number1', text: 'Read a number', goal: 1, ev: 'number' },
    { id: 'train1', text: 'Teach the app one sound', goal: 1, ev: 'train' },
    { id: 'dino3', text: 'Give Dino 3 sounds', goal: 3, ev: 'dino' }
  ];
  var TREASURES = ['💎 Crystal', '👑 Crown', '🗝️ Golden key', '🌟 Super star', '🛡️ Shield', '🚀 Rocket', '🧭 Compass', '🔮 Orb'];
  S.WORLD_PINS = [
    { code: 'PIN-VAN-001', emoji: '🍲', place: 'Vancouver, Canada', story: 'A neighbour shared soup.' },
    { code: 'PIN-NBO-002', emoji: '🌳', place: 'Nairobi, Kenya', story: 'Kids planted a tree.' },
    { code: 'PIN-LIM-003', emoji: '📚', place: 'Lima, Peru', story: 'A library read stories out loud.' },
    { code: 'PIN-DEL-004', emoji: '💧', place: 'Delhi, India', story: 'A family shared clean water.' },
    { code: 'PIN-SYD-005', emoji: '🐨', place: 'Sydney, Australia', story: 'Helpers rescued a koala.' },
    { code: 'PIN-OSL-006', emoji: '🧤', place: 'Oslo, Norway', story: 'Warm mittens for everyone.' }
  ];
  var pending = [];
  function rewardsBlocked() { return Date.now() - (T.s.lastEmergencyAt || 0) < 120000 || !$('#confirm').hidden || S.current === 'grownups'; } // never during/after emergencies, never over grown-up settings
  S.queueReward = function (r) { pending.push(r); S.flushRewards(); };
  S.flushRewards = function () {
    if (!pending.length || rewardsBlocked() || !$('#reward').hidden) return;
    S.showReward(pending.shift());
  };
  S.showReward = function (r) {
    var M = (window.TALK_MEDIA && TALK_MEDIA.badges) || {}, m = r.badge ? M[r.badge] : null, box = $('#reward-media');
    $('#reward-title').textContent = r.title; $('#reward-text').textContent = r.text; box.innerHTML = '';
    if (m && m.video && !T.s.calm) {
      var v = el('video', { src: m.video, muted: '', autoplay: '', playsinline: '', loop: '', 'aria-label': r.title, poster: m.poster || '' });
      v.muted = true; box.appendChild(v); var p = v.play(); if (p && p.catch) p.catch(function () {});
      if (m.captions) box.appendChild(el('p', { class: 'kid' }, esc(m.captions)));
    } else if (m && m.poster) {
      box.appendChild(el('img', { src: m.poster, alt: r.title }));
    } else {
      box.appendChild(el('div', { class: 'rewardstill', 'aria-hidden': 'true' }, r.emoji || '🏅'));
      if (r.badge && m && !m.video) box.appendChild(el('p', { class: 'slot-note' }, 'Award video slot: ' + esc(m.slot) + ' (video not added yet)'));
    }
    $('#reward').hidden = false; T.sfx('yay');
    if (r.narr) T.play(r.narr); else T.caption(r.text);
    T.stats.rewards = (T.stats.rewards || []).concat([r.badge || r.kind]);
    T.notify(r.title, 'info');
    setTimeout(function () { $('#reward-close').focus(); }, 30);
  };
  function bump(ev, n) {
    T.s.missions[ev] = (T.s.missions[ev] || 0) + (n || 1);
    MISSIONS.forEach(function (m) {
      var key = 'done-' + m.id;
      if (!T.s.missions[key] && (m.ev === 'distinct' ? Object.keys(T.s.usedCards).length : (T.s.missions[m.ev] || 0)) >= m.goal) {
        T.s.missions[key] = 1;
        var tr = TREASURES[T.s.treasures.length % TREASURES.length]; T.s.treasures.push(tr);
        S.queueReward({ kind: 'mission', title: 'Mission complete!', text: m.text + '. You found a treasure: ' + tr, emoji: tr.split(' ')[0], narr: 'mission' });
      }
    });
    T.save();
  }
  S.onCardUsed = function (c) {
    if (c.emergency) return;
    T.s.usedCards[c.id] = 1;
    if (c.col === 'happy') { T.s.happyUses++; bump('happy'); }
    bump('distinct', 0);
    if (!T.s.badges.science && Object.keys(T.s.usedCards).length >= 5) {
      T.s.badges.science = Date.now();
      S.queueReward({ kind: 'badge', badge: 'science', title: 'Science Award unlocked!', text: "You've unlocked the science award! You used 5 different cards.", emoji: '🔬', narr: 'badge-science' });
    }
    if (!T.s.badges.kindness && T.s.happyUses >= 3) {
      T.s.badges.kindness = Date.now(); T.s.tokens += 20;
      S.queueReward({ kind: 'badge', badge: 'kindness', title: '20 Kindness Tokens!', text: "You've been awarded 20 kindness tokens!", emoji: '🪙', narr: 'badge-kindness' });
    }
    if (Math.random() < (T.testMode ? 0 : 0.12)) { T.s.tokens++; T.toast('🪙 You found a token!'); }
    T.save(); S.flushRewards();
  };
  S.addMystery = function (code, via) {
    code = String(code || '').trim().toUpperCase();
    if (!/^[A-Z0-9-]{4,32}$/.test(code)) return false;
    if (T.s.mysteryTokens.some(function (m) { return m.code === code; })) return false;
    var pin = S.WORLD_PINS.filter(function (p) { return p.code === code; })[0] || { code: code, emoji: '🗺️', place: 'A world pin', story: 'A mystery token from the kindness map.' };
    T.s.mysteryTokens.push({ code: code, emoji: pin.emoji, place: pin.place, story: pin.story, via: via || 'app', t: Date.now() });
    T.s.tokens += 5; T.save();
    S.queueReward({ kind: 'mystery', title: 'Mystery token!', text: pin.emoji + ' ' + pin.place + ': ' + pin.story, emoji: pin.emoji, narr: 'mystery' });
    return true;
  };
  S.randomMystery = function () {
    var left = S.WORLD_PINS.filter(function (p) { return !T.s.mysteryTokens.some(function (m) { return m.code === p.code; }); });
    if (!left.length) { T.toast('You found every sample world pin!'); return; }
    S.addMystery(left[Math.floor(Math.random() * left.length)].code, 'sample');
  };
  S.renderRewards = function () {
    var p = $('#play-rewards'), s = T.s;
    var power = s.tokens + s.treasures.length * 10 + s.mysteryTokens.length * 5;
    var html = '<h3>🏅 Badges</h3><div class="badgegrid">' +
      '<div class="badge ' + (s.badges.science ? '' : 'locked') + '" data-badge="science"><div class="em">🔬</div><b>Science Award</b><p>' + (s.badges.science ? 'Unlocked!' : 'Use 5 different cards') + '</p>' + (s.badges.science ? '<button type="button" class="small" data-replay="science">▶️ Watch again</button>' : '') + '</div>' +
      '<div class="badge ' + (s.badges.kindness ? '' : 'locked') + '" data-badge="kindness"><div class="em">🪙</div><b>20 Kindness Tokens</b><p>' + (s.badges.kindness ? 'Awarded!' : 'Use Happy Times or friend cards 3 times') + '</p>' + (s.badges.kindness ? '<button type="button" class="small" data-replay="kindness">▶️ Watch again</button>' : '') + '</div></div>';
    html += '<h3>⚡ Hero power: ' + power + '</h3><p class="kid">🪙 Tokens: ' + s.tokens + ' · Treasures: ' + (s.treasures.join(' ') || 'none yet') + '</p>';
    html += '<h3>🎯 Missions</h3><ul>' + MISSIONS.map(function (m) { var n = m.ev === 'distinct' ? Object.keys(s.usedCards).length : (s.missions[m.ev] || 0); return '<li>' + (s.missions['done-' + m.id] ? '✅ ' : '⬜ ') + esc(m.text) + ' (' + Math.min(n, m.goal) + '/' + m.goal + ')</li>'; }).join('') + '</ul>';
    html += '<h3>🗺️ Mystery tokens from world pins</h3><p>' + (s.mysteryTokens.map(function (m) { return m.emoji + ' ' + esc(m.place); }).join(' · ') || 'None yet.') + '</p><button type="button" class="big" id="open-mystery">🎁 Open a mystery token</button>';
    p.innerHTML = html;
    $('#open-mystery').addEventListener('click', S.randomMystery);
    $$('[data-replay]', p).forEach(function (b) { b.addEventListener('click', function () { var k = b.dataset.replay; S.showReward(k === 'science' ? { badge: 'science', title: 'Science Award', text: "You've unlocked the science award!", emoji: '🔬', narr: 'badge-science' } : { badge: 'kindness', title: '20 Kindness Tokens', text: "You've been awarded 20 kindness tokens!", emoji: '🪙', narr: 'badge-kindness' }); }); });
  };
  S.showPlay = function (tab) {
    S.playTab = tab;
    ['dino', 'hero', 'rewards'].forEach(function (k) { $('#play-' + k).hidden = k !== tab; });
    $$('[data-play]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.play === tab ? 'true' : 'false'); });
    if (tab === 'rewards') S.renderRewards();
    if (tab === 'dino' && T.Sound) T.Sound.renderDino();
    if (tab === 'hero' && T.Hero) T.Hero.render();
  };

  /* ---------- Help guide ---------- */
  S.renderGuide = function () { var g = $('#guide'); if (!g.dataset.done) { g.innerHTML = window.TALK_HELP_HTML || ''; g.dataset.done = '1'; } };

  /* ---------- Grown-ups ---------- */
  function chk(key, label, path) {
    var v = path ? T.s[path][key] : T.s[key];
    return '<label><input type="checkbox" data-set="' + key + '"' + (path ? ' data-path="' + path + '"' : '') + (v ? ' checked' : '') + '> ' + label + '</label>';
  }
  function rng(key, label, min, max, step) { return '<label>' + label + ' <input type="range" data-set="' + key + '" min="' + min + '" max="' + max + '" step="' + step + '" value="' + T.s[key] + '"> <output>' + T.s[key] + '</output></label>'; }
  S.renderGrownups = function () {
    var s = T.s, g = $('#grownups');
    var html = '<div class="btnrow"><button type="button" class="big" data-gu="caregiver">🧑‍🍼 Caregiver view</button><button type="button" class="big" data-gu="lock">🔒 Lock grown-ups</button></div>';
    html += '<details class="panel" open><summary><h3>🎤 Train sounds</h3></summary><div id="gu-sound"></div></details>';
    html += '<details class="panel"><summary><h3>🙋 Train movements (camera)</h3></summary><div id="gu-move"></div></details>';
    html += '<details class="panel"><summary><h3>👆 How I choose</h3></summary><div id="gu-access"></div></details>';
    html += '<details class="panel"><summary><h3>📶 Pair a caregiver phone</h3></summary><div id="gu-pair"></div></details>';
    html += '<details class="panel"><summary><h3>🔔 Alerts</h3></summary>' +
      chk('sound', 'Loud alarm sound', 'alerts') + chk('flash', 'Flash the screen edges', 'alerts') + chk('vibrate', 'Vibrate', 'alerts') + chk('remote', 'Alert paired caregiver phone', 'alerts') + chk('notify', 'Show a notification on the caregiver phone', 'alerts') + chk('trainingQuiet', 'Training: no alarm sound (still flashes)', 'alerts') +
      '<p><b>Which cards raise an alert:</b></p>' + chk('pain', 'Pain, headache, tummy', 'alertCards') + chk('help', 'Help', 'alertCards') + chk('doctor', 'Doctor', 'alertCards') + chk('call911', 'Call 911', 'alertCards') + chk('other', 'Other emergency cards', 'alertCards') + '</details>';
    html += '<details class="panel"><summary><h3>👫 Friends and contacts</h3></summary>' +
      '<label>Mom\'s name <input type="text" data-set="momName" value="' + esc(s.momName) + '"></label>' +
      '<label>Mom\'s phone number <input type="tel" data-set="momNumber" value="' + esc(s.momNumber) + '"></label>' +
      '<form id="gu-friend" class="btnrow"><label>New friend <input type="text" id="gu-friend-name" maxlength="30"></label><button type="submit" class="big">➕ Add friend</button></form>' +
      '<p>Friends: ' + (s.friends.map(esc).join(', ') || 'none added yet') + '</p></details>';
    html += '<details class="panel"><summary><h3>👀 Seeing, hearing and comfort</h3></summary>' +
      '<label>Hearing profile <select data-set="hearing"><option value="hearing">Sound and words</option><option value="captions">Captions only</option><option value="vibrate">Captions + vibration</option><option value="flash">Visual flash only</option></select></label>' +
      chk('captions', 'Show captions for everything spoken') + rng('captionSize', 'Caption size', 0.8, 2.5, 0.1) +
      rng('textSize', 'Text size', 0.8, 2, 0.1) + rng('speechRate', 'Speech speed', 0.6, 1.4, 0.05) +
      chk('largeText', 'Large text') + chk('highContrast', 'High contrast') + chk('warm', 'Warm high-contrast colours (older adults)') + chk('simpleMenus', 'Simple menus (fewer buttons)') +
      chk('calm', 'Calm mode (no animations, no effect sounds)') + chk('haptics', 'Haptics (buzz on taps)') + chk('pan', 'Left-right sound by card position') +
      '<label>Age tier <select data-set="age"><option value="toddler">Toddler (1.5 to 4)</option><option value="child">Child (5 to 12)</option><option value="adult">Teen and adult</option></select></label>' +
      '<label>Card voice <select data-set="voice"><option value="child">Child voice (recorded)</option><option value="adult">Grown-up (device voice)</option><option value="device">Device voice</option></select></label>' +
      '<label>Theme <select data-set="theme"><option value="auto">Match my device</option><option value="light">Light</option><option value="dark">Dark</option></select></label></details>';
    html += '<details class="panel"><summary><h3>🗒️ Activity log and data</h3></summary>' +
      '<div class="btnrow"><button type="button" class="big" data-gu="mail">✉️ Email the log</button><button type="button" class="big" data-gu="print">🖨️ Print the log</button><button type="button" class="big" data-gu="wipe">🗑️ Delete all data on this device</button></div>' +
      '<label>Change PIN <input type="text" inputmode="numeric" maxlength="8" data-set="pin" value="' + esc(s.pin) + '"></label>' +
      '<p>Everything here is stored only on this device. Nothing is sent anywhere.</p></details>';
    g.innerHTML = html;
    $$('select[data-set]', g).forEach(function (sel) { sel.value = s[sel.dataset.set]; });
    if (T.Sound) T.Sound.renderTrainer($('#gu-sound'));
    if (T.Camera) T.Camera.renderTrainer($('#gu-move'));
    if (T.Access) { T.Access.renderSettings($('#gu-access')); T.Access.renderPair($('#gu-pair')); }
  };
  function onGrownupsChange(e) {
    var t = e.target, key = t.dataset.set; if (!key) return;
    var val = t.type === 'checkbox' ? t.checked : t.type === 'range' ? parseFloat(t.value) : t.value;
    if (t.dataset.path) T.s[t.dataset.path][key] = val; else T.s[key] = val;
    if (t.type === 'range' && t.nextElementSibling) t.nextElementSibling.textContent = val;
    T.save(); S.applyAppearance();
    if (key === 'momName') T.Board.render();
    if (key === 'simpleMenus' || key === 'age') S.applyModeClasses();
  }
  S.exportLog = function (how) {
    var lines = T.s.log.slice(0, 100).map(function (l) { return new Date(l.t).toLocaleString() + ' | ' + l.kind + ' | ' + l.text + (l.source ? ' (' + l.source + ')' : ''); });
    var body = 'Talk Cards activity log (from this device only)\n\n' + lines.join('\n');
    if (how === 'mail') { var href = 'mailto:?subject=' + encodeURIComponent('Talk Cards activity log') + '&body=' + encodeURIComponent(body.slice(0, 1800)); S.lastMailto = href; location.href = href; }
    else { var w = window.open('', '_blank'); if (w) { w.document.write('<pre style="font:16px system-ui;white-space:pre-wrap">' + esc(body) + '</pre>'); w.document.close(); w.print(); } }
    return body;
  };

  /* ---------- modes (?mode=kids / family / caregiver) ---------- */
  S.mode = 'main';
  S.applyModeClasses = function () {
    document.body.classList.toggle('mode-kids', S.mode === 'kids');
    document.body.classList.toggle('mode-family', S.mode === 'family');
    document.body.classList.toggle('simple', !!T.s.simpleMenus || S.mode === 'family');
    document.body.classList.toggle('toddler', T.s.age === 'toddler');
  };

  S.init = function () {
    S.applyAppearance(); S.renderNumbers();
    if (window.matchMedia) matchMedia('(prefers-color-scheme: dark)').addEventListener('change', S.applyAppearance);
    $$('.navbtn').forEach(function (b) { b.addEventListener('click', function () { S.show(b.dataset.screen); }); });
    $('#help-pin').addEventListener('click', function () { S.show('help'); });
    $('#sos-btn').addEventListener('click', function () { S.show('talk'); T.Board.showTab('important'); var c = $('#col-important'); if (c) c.scrollIntoView({ block: 'start' }); });
    $('#theme-btn').addEventListener('click', function () {
      var dark = document.documentElement.getAttribute('data-theme') === 'dark'; T.s.theme = dark ? 'light' : 'dark'; T.save(); S.applyAppearance();
    });
    $('#calm-btn').addEventListener('click', function () { T.s.calm = !T.s.calm; T.save(); S.applyAppearance(); T.toast(T.s.calm ? 'Calm mode on' : 'Calm mode off'); });
    $('#large-btn').addEventListener('click', function () { T.s.largeText = !T.s.largeText; T.save(); S.applyAppearance(); });
    $('#welcome-start').addEventListener('click', S.startFromWelcome);
    $('#pin-ok').addEventListener('click', pinSubmit);
    $('#pin-in').addEventListener('keydown', function (e) { if (e.key === 'Enter') pinSubmit(); });
    $('#pin-cancel').addEventListener('click', function () { $('#pin').hidden = true; S._pinOk = null; });
    // player
    $('#pl-play').addEventListener('click', function () { var a = T.player; if (a.paused) { a.play(); this.textContent = '⏸ Pause'; } else { a.pause(); this.textContent = '▶️ Play'; } });
    $('#pl-replay').addEventListener('click', function () { S.playChapter(pl.idx); });
    $('#pl-skip').addEventListener('click', function () { if (pl.idx + 1 < pl.list.length) S.playChapter(pl.idx + 1); else S.closeVideo(false); });
    $('#pl-close').addEventListener('click', function () { S.closeVideo(false); });
    $('#chapters').addEventListener('click', function (e) { var b = e.target.closest('[data-ch]'); if (b) S.playChapter(+b.dataset.ch); });
    // lessons
    $('#ls-next').addEventListener('click', S.lessonNext);
    $('#ls-back').addEventListener('click', S.lessonBack);
    $('#ls-again').addEventListener('click', S.lessonStep);
    $('#ls-show').addEventListener('click', function () { var p = $('#lesson-pic'); p.classList.remove('show'); void p.offsetWidth; p.classList.add('show'); T.stats.showMe = (T.stats.showMe || 0) + 1; });
    $('#ls-close').addEventListener('click', function () { $('#lesson').hidden = true; T.stop(); });
    // help
    $('#help-video').addEventListener('click', function () { S.playVideo('welcome'); });
    $('#help-tour').addEventListener('click', function () { S.playVideo('tour'); });
    $('#help-lessons').addEventListener('click', function () { S.openLessons(0); });
    document.addEventListener('click', function (e) { var b = e.target.closest('[data-narr]'); if (b) T.narrate(b.dataset.narr); });
    // learn
    $('#mix').addEventListener('click', function (e) { var b = e.target.closest('.blob'); if (b) S.mixTouch(b.dataset.color); });
    $('#numgrid').addEventListener('click', function (e) { var b = e.target.closest('[data-num]'); if (!b) return; var n = +b.dataset.num, w = TalkNumbers.numberToWords(n); T.playSeq(TalkNumbers.wordAudioKeys(w.tokens), String(n) + ': ' + w.words); T.emit('attempt', { id: 'num-' + n, label: String(n), phrase: w.words, source: 'tap' }); });
    $('#numform').addEventListener('submit', function (e) { e.preventDefault(); S.readNumber($('#numin').value); });
    // play
    $$('[data-play]').forEach(function (b) { b.addEventListener('click', function () { S.showPlay(b.dataset.play); }); });
    $('#reward-close').addEventListener('click', function () { $('#reward').hidden = true; var v = $('#reward-media video'); if (v) v.pause(); S.flushRewards(); });
    // grown-ups
    var g = $('#grownups');
    g.addEventListener('change', onGrownupsChange);
    g.addEventListener('input', function (e) { if (e.target.type === 'range' || e.target.type === 'text' || e.target.type === 'tel') onGrownupsChange(e); });
    g.addEventListener('submit', function (e) { if (e.target.id === 'gu-friend') { e.preventDefault(); var n = $('#gu-friend-name').value; if (n.trim()) { T.Board.addFriend(n); S.show('grownups'); } } });
    g.addEventListener('click', function (e) {
      var b = e.target.closest('[data-gu]'); if (!b) return; var a = b.dataset.gu;
      if (a === 'caregiver') T.Access.openCaregiver(); else if (a === 'lock') { S.unlocked = false; S.show('talk'); }
      else if (a === 'mail' || a === 'print') S.exportLog(a);
      else if (a === 'wipe' && confirm('Delete all Talk Cards data on this device? This cannot be undone.')) { T.resetAll(); ['sounds', 'moves', 'hero'].forEach(function (st) { T.idbClear(st).catch(function () {}); }); location.reload(); }
    });
    // one-button help mode
    $('#onebutton-btn').addEventListener('click', function () { $('#onebutton').hidden = false; $('#ob-help').focus(); });
    $('#ob-help').addEventListener('click', function () { T.Board.use('help', 'one-button'); });
    $('#ob-exit').addEventListener('click', function () { S.requirePin('Exit one-button mode', function () { $('#onebutton').hidden = true; }); });
    T.on('cardUsed', S.onCardUsed);
    T.on('mission', function (ev) { bump(ev); S.flushRewards(); });
  };
})();
