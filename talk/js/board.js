/* Talk board: three columns of cartoon cards, expand/collapse, speak, zoom, tabs, two-tap calls, pain follow-up, friends. */
(function () {
  'use strict';
  var T = window.Talk, D = window.TALK_DATA;
  var $ = T.$, $$ = T.$$, el = T.el, esc = T.esc;
  var B = T.Board = {};
  B.cards = {}; // id -> card
  D.columns.forEach(function (col) { col.groups.forEach(function (g) { g.cards.forEach(function (c) { c.col = col.key; B.cards[c.id] = c; }); }); });

  B.svg = function (icon, label) {
    var body = D.art[icon] || D.art._default;
    return '<svg class="art" viewBox="0 0 100 100" role="img" aria-label="' + esc(label) + ' drawing" focusable="false"><title>' + esc(label) + '</title>' + body + '</svg>';
  };
  function alertType(c) {
    if (c.call === '911') return 'call911';
    if (c.icon === 'pain' || c.icon === 'headache' || c.icon === 'tummy') return 'pain';
    if (c.icon === 'hand') return 'help';
    if (c.icon === 'doctor') return 'doctor';
    return 'other';
  }
  B.alertType = alertType;

  /* ---------- friends (localStorage only) ---------- */
  function friendCards() {
    var base = D.columns[1].groups.filter(function (g) { return g.key === 'friends'; })[0].cards;
    var named = base.filter(function (c) { return !c.placeholder; });
    var extra = T.s.friends.map(function (n, i) {
      var id = 'friend-' + i;
      var ph = D.friendPhrases.map(function (p) { return p.replace('{n}', n); });
      var c = { id: id, icon: i % 2 ? 'friend-boy' : 'friend-girl', label: n, phrase: ph[0], sound: n.slice(0, 3).toLowerCase(), note: 'A friend added by the trainer. Use a real photo when you can, and practise before visits.', type: 'people', group: 'friends', extra: ph.slice(1), custom: true, col: 'happy' };
      B.cards[id] = c; return c;
    });
    var slots = base.filter(function (c) { return c.placeholder; });
    var list = named.concat(extra);
    // keep the 100-card structure: each placeholder slot becomes the next added friend; one "Add friend" card is always shown
    var shownSlots = Math.max(1, slots.length - extra.length);
    for (var i = 0; i < shownSlots; i++) list.push(slots[Math.min(i, slots.length - 1)]);
    return list;
  }

  /* ---------- rendering ---------- */
  function cardHTML(c) {
    var cls = 'card t-' + c.type + (c.emergency ? ' emergency' : '') + (c.pinned ? ' pinned' : '') + (c.placeholder ? ' add' : '');
    return '<div class="cardwrap" data-id="' + c.id + '"><button class="' + cls + '" type="button" aria-expanded="false" data-id="' + c.id + '"' +
      ' aria-label="' + esc(c.placeholder ? 'Add a friend' : c.label + (c.pinned ? ' (pinned)' : '')) + '">' +
      (c.pinned ? '<span class="pin" aria-hidden="true">📌</span>' : '') +
      B.svg(c.icon, c.label) + '<span class="word">' + esc(c.placeholder ? 'Add friend' : c.label) + '</span></button></div>';
  }
  B.render = function () {
    var board = $('#board'); board.innerHTML = '';
    D.columns.forEach(function (col, ci) {
      var sec = el('section', { class: 'col col-' + col.key, id: 'col-' + col.key, 'aria-labelledby': 'h-' + col.key, role: 'tabpanel' });
      var head = '<div class="colhead"><h2 id="h-' + col.key + '"><span aria-hidden="true">' + col.icon + '</span> ' + esc(col.title) + '</h2>' +
        '<button class="howbtn" type="button" data-how="' + col.key + '">🔊 How it works</button></div>';
      var html = head;
      col.groups.forEach(function (g) {
        var cards = g.key === 'friends' ? friendCards() : g.cards;
        html += '<h3 class="grouph">' + esc(g.title) + '</h3><div class="grid" data-group="' + g.key + '">' + cards.map(cardHTML).join('') + '</div>';
      });
      sec.innerHTML = html;
      board.appendChild(sec);
    });
    B.applyTab();
    T.emit('boardRendered');
  };

  /* ---------- expansion ---------- */
  function details(c) {
    var t = D.typeNames[c.type] || '';
    var h = '<div class="details" role="region" aria-label="' + esc(c.label) + ' details">';
    h += '<p class="phrase">“' + esc(c.phrase) + '”</p>';
    h += '<div class="btnrow"><button class="big speak" type="button" data-act="speak">🔊 Speak</button>';
    if (c.call) h += '<button class="big callbtn" type="button" data-act="call">📞 ' + (c.call === '911' ? 'Call 911' : 'Call ' + esc(T.s.momName)) + '</button>';
    h += '</div>';
    if (c.painFollowUp) {
      h += '<div class="pain" aria-label="What kind of pain?"><p class="kid">What kind of pain?</p><div class="btnrow">' +
        '<button class="big sharp" type="button" data-pain="sharp">⚡ Sharp</button><button class="big dull" type="button" data-pain="dull">☁️ Dull</button></div>' +
        '<p class="kid">Where does it hurt?</p><div class="bodymap">' + D.painParts.map(function (p) { return '<button type="button" data-part="' + p + '">' + p + '</button>'; }).join('') + '</div></div>';
    }
    if (c.extra) {
      h += '<div class="extra"><p class="kid">More to say:</p>' + c.extra.map(function (x, i) { return '<button class="big xphrase" type="button" data-x="' + i + '">🗨️ ' + esc(x) + '</button>'; }).join('') + '</div>';
    }
    h += '<div class="adult"><p><b>Example learner sound:</b> “' + esc(c.sound) + '” <i>(an example only; use the learner\'s own sound)</i></p>';
    h += '<p><b>Trainer note:</b> ' + esc(c.note) + '</p>';
    if (t) h += '<p class="typetag">Colour code: ' + esc(t) + '</p>';
    if (c.call) h += '<p class="demo-note">⚠️ Demo: the call opens your phone dialer only after the second tap. In a real emergency, use your phone\'s own emergency dialer.</p>';
    if (c.custom) h += '<button type="button" class="small" data-act="rmfriend">Remove this friend</button>';
    h += '<p class="trained" data-trained="' + c.id + '"></p></div></div>';
    return h;
  }
  B.collapseAll = function (except) {
    $$('.cardwrap.open').forEach(function (w) { if (w !== except) { w.classList.remove('open'); var d = w.querySelector('.details'); if (d) d.remove(); w.querySelector('.card').setAttribute('aria-expanded', 'false'); } });
  };
  B.expand = function (id, opts) {
    opts = opts || {};
    var w = $('.cardwrap[data-id="' + id + '"]'); if (!w) return null;
    if (w.classList.contains('open')) return w;
    B.collapseAll(w);
    var c = B.cards[id];
    w.classList.add('open'); w.querySelector('.card').setAttribute('aria-expanded', 'true');
    w.insertAdjacentHTML('beforeend', details(c));
    T.sfx('whoosh', panFor(w));
    if (T.Sound) T.Sound.showTrained(c.id);
    if (!opts.noScroll && w.scrollIntoView) w.scrollIntoView({ block: 'nearest', behavior: T.reducedMotion() ? 'auto' : 'smooth' });
    return w;
  };
  B.collapse = function (id) { var w = $('.cardwrap[data-id="' + id + '"]'); if (w) B.collapseAll(null); };
  function panFor(node) { var r = node.getBoundingClientRect(); return ((r.left + r.width / 2) / innerWidth) * 2 - 1; }

  /* Main entry: a card was chosen by any input (tap, switch, gaze, sound, movement). */
  B.use = function (id, source) {
    var c = B.cards[id]; if (!c) return;
    source = source || 'tap';
    if (c.placeholder) { B.addFriendDialog(); return; }
    var w = $('.cardwrap[data-id="' + id + '"]');
    if (w) { var b = w.querySelector('.card'); b.classList.remove('bounce'); void b.offsetWidth; b.classList.add('bounce'); }
    if (source !== 'tap-collapse') B.expand(id, { noScroll: source === 'tap' });
    T.say(c.phrase, c.custom ? null : 'p-' + c.id);
    T.log('card', c.phrase, { id: id, source: source, emergency: !!c.emergency });
    T.emit('attempt', { id: id, label: c.label, phrase: c.phrase, source: source, emergency: !!c.emergency });
    if (c.emergency) {
      T.s.lastEmergencyAt = Date.now(); T.save();
      B.raiseAlert(c, source);
      if (c.call) B.confirmCall(c);
    } else {
      T.emit('cardUsed', c);
    }
  };

  /* ---------- emergency alerts (sound / flash / vibration / caregiver phone) ---------- */
  B.raiseAlert = function (c, source) {
    var type = alertType(c), a = T.s.alerts;
    if (!T.s.alertCards[type]) return;
    T.stats.alerts = (T.stats.alerts || 0) + 1;
    var soundOn = a.sound && !a.trainingQuiet && T.s.hearing === 'hearing';
    if (soundOn) T.sfx('alarm');
    if (a.flash || T.s.hearing !== 'hearing') T.flash('alert');
    if (a.vibrate || T.s.hearing === 'vibrate') T.vibrate([300, 120, 300, 120, 600]);
    T.emit('alert', { id: c.id, label: c.label, phrase: c.phrase, type: type, source: source, t: Date.now() });
  };

  /* ---------- two-tap call confirm, auto-cancel after 5 s ---------- */
  var cTimer = null;
  B.confirmCall = function (c) {
    var dlg = $('#confirm'), is911 = c.call === '911';
    var num = is911 ? '911' : (T.s.momNumber || '').replace(/[^\d+]/g, '');
    $('#confirm-title').textContent = is911 ? 'Call 911?' : 'Call ' + T.s.momName + '?';
    $('#confirm-yes').setAttribute('href', 'tel:' + num);
    $('#confirm-yes').setAttribute('aria-label', 'Yes, call ' + (is911 ? '911' : T.s.momName));
    dlg.hidden = false; dlg.dataset.card = c.id;
    T.play(is911 ? 'confirm-911' : 'confirm-mom');
    var left = 5; $('#confirm-count').textContent = left;
    clearInterval(cTimer);
    cTimer = setInterval(function () { left--; $('#confirm-count').textContent = left; if (left <= 0) B.cancelCall(true); }, 1000);
    setTimeout(function () { $('#confirm-yes').focus(); }, 50);
  };
  B.cancelCall = function (auto) {
    clearInterval(cTimer); var dlg = $('#confirm'); if (dlg.hidden) return;
    dlg.hidden = true; T.stats.cancelled = (T.stats.cancelled || 0) + 1;
    T.log('call', auto ? 'Call cancelled (5 s timeout)' : 'Call cancelled');
    T.play('cancelled');
  };
  B.callConfirmed = function () {
    clearInterval(cTimer); $('#confirm').hidden = true; T.stats.calls = (T.stats.calls || 0) + 1;
    T.log('call', 'Call confirmed: ' + $('#confirm-yes').getAttribute('href'));
  };

  /* ---------- add friend ---------- */
  B.addFriendDialog = function () {
    T.Screens.requirePin('Add a friend', function () {
      var name = (window.prompt('Friend\'s name (saved on this device only):') || '').trim().slice(0, 30);
      if (!name) return;
      B.addFriend(name);
    });
  };
  B.addFriend = function (name) {
    name = String(name).replace(/[<>]/g, '').trim().slice(0, 30); if (!name) return;
    T.s.friends.push(name); T.save(); B.render(); B.showTab('happy');
    T.toast('Added ' + name + ' to the Friends List');
  };

  /* ---------- tabs (phones) ---------- */
  B.tab = 'important';
  B.showTab = function (key) { B.tab = key; B.applyTab(); };
  B.applyTab = function () {
    $$('#tabs [role=tab]').forEach(function (t) { var on = t.dataset.tab === B.tab; t.setAttribute('aria-selected', on ? 'true' : 'false'); t.tabIndex = on ? 0 : -1; });
    $$('#board .col').forEach(function (c) { c.classList.toggle('active', c.id === 'col-' + B.tab); });
  };

  /* ---------- zoom: buttons, ctrl+wheel, two-finger pinch ---------- */
  B.setZoom = function (z) {
    z = Math.max(0.6, Math.min(3, Math.round(z * 100) / 100));
    T.s.zoom = z; T.save();
    document.documentElement.style.setProperty('--zoom', z);
    var o = $('#zoom-level'); if (o) o.textContent = Math.round(z * 100) + '%';
  };
  function initZoom() {
    var board = $('#board');
    board.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return; e.preventDefault();
      B.setZoom(T.s.zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1));
    }, { passive: false });
    var start = null;
    function dist(t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy); }
    board.addEventListener('touchstart', function (e) { if (e.touches.length === 2) { start = { d: dist(e.touches), z: T.s.zoom }; } }, { passive: true });
    board.addEventListener('touchmove', function (e) {
      if (start && e.touches.length === 2) { e.preventDefault(); B.setZoom(start.z * dist(e.touches) / start.d); B._pinched = true; }
    }, { passive: false });
    board.addEventListener('touchend', function (e) { if (e.touches.length < 2) start = null; });
    B.setZoom(T.s.zoom || 1);
  }

  /* ---------- events ---------- */
  function onClick(e) {
    var t = e.target.closest('button, a'); if (!t) return;
    var w = t.closest('.cardwrap'), id = w && w.dataset.id, c = id && B.cards[id];
    if (t.classList.contains('card')) {
      if (w.classList.contains('open') && !c.call) { B.collapseAll(null); return; }
      B.use(id, 'tap'); return;
    }
    if (t.dataset.how) { T.narrate('how-' + t.dataset.how); return; }
    if (!c) return;
    var act = t.dataset.act;
    if (act === 'speak') { T.say(c.phrase, c.custom ? null : 'p-' + c.id); T.emit('attempt', { id: id, label: c.label, phrase: c.phrase, source: 'speak', emergency: !!c.emergency }); }
    else if (act === 'call') B.confirmCall(c);
    else if (act === 'rmfriend') { var i = parseInt(id.split('-')[1], 10); T.s.friends.splice(i, 1); T.save(); B.render(); B.showTab('happy'); }
    else if (t.dataset.pain) { B.painKind = t.dataset.pain; T.play('pain-' + t.dataset.pain); T.log('pain', t.dataset.pain); }
    else if (t.dataset.part) {
      var k = B.painKind; var text = 'My ' + t.dataset.part + ' hurts.' + (k ? (k === 'sharp' ? " It's a sharp pain." : " It's a dull, aching pain.") : '');
      T.caption(text); T.play('pain-' + t.dataset.part, { caption: text }).then(function () { if (k) T.play('pain-' + k, { caption: text }); });
      T.log('pain', text); T.emit('attempt', { id: id, label: 'Pain', phrase: text, source: 'tap', emergency: true });
    } else if (t.dataset.x != null) {
      var x = c.extra[+t.dataset.x]; T.say(x, c.custom ? null : 'p-' + c.id + '-x' + (+t.dataset.x + 1));
      T.emit('cardUsed', c); T.emit('attempt', { id: id, label: c.label, phrase: x, source: 'tap' });
    }
  }
  B.init = function () {
    B.render(); initZoom();
    $('#board').addEventListener('click', onClick);
    $('#zoom-in').addEventListener('click', function () { B.setZoom(T.s.zoom + 0.2); });
    $('#zoom-out').addEventListener('click', function () { B.setZoom(T.s.zoom - 0.2); });
    $('#zoom-reset').addEventListener('click', function () { B.setZoom(1); });
    $$('#tabs [role=tab]').forEach(function (t) {
      t.addEventListener('click', function () { B.showTab(t.dataset.tab); });
      t.addEventListener('keydown', function (e) {
        var tabs = $$('#tabs [role=tab]'), i = tabs.indexOf(t);
        if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { var n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); B.showTab(n.dataset.tab); }
      });
    });
    $('#confirm-no').addEventListener('click', function () { B.cancelCall(false); });
    $('#confirm-yes').addEventListener('click', function () { B.callConfirmed(); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !$('#confirm').hidden) B.cancelCall(false); });
  };
})();
