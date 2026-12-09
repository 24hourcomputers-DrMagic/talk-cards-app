/* Start-up: modes, service worker (scope ./ only), token hooks, first-run flow. */
(function () {
  'use strict';
  var T = window.Talk, $ = T.$;
  var params = new URLSearchParams(location.search), hash = location.hash.replace('#', '');
  T.testMode = params.get('test') === '1';
  var mode = params.get('mode') || (['kids', 'family', 'caregiver'].indexOf(hash) >= 0 ? hash : 'main');
  T.Screens.mode = mode;

  T.Board.init(); T.Screens.init(); T.Sound.init(); T.Hero.init(); T.Access.init(); T.Camera.init();
  T.Screens.applyModeClasses();

  /* sign-language clip slot in every expanded core card (no clips are invented; empty slots say "clip coming") */
  T.on('boardRendered', function () {});
  var origExpand = T.Board.expand;
  T.Board.expand = function (id, opts) {
    var w = origExpand(id, opts);
    var M = window.TALK_MEDIA && TALK_MEDIA.signs;
    if (w && M && Object.prototype.hasOwnProperty.call(M, id) && !w.querySelector('.signslot')) {
      var clip = M[id], box = T.el('div', { class: 'signslot' });
      box.innerHTML = clip ? '<p><b>🤟 Sign</b></p><video src="' + clip + '" muted loop autoplay playsinline aria-label="Sign language for ' + T.esc(T.Board.cards[id].label) + '" style="max-width:240px;border-radius:12px"></video>'
        : '<p class="slot-note">🤟 Sign-language clip coming (slot: signs/' + id + '.mp4). No clip is shown until a verified one is added.</p>';
      var d = w.querySelector('.details .adult'); if (d) d.parentNode.insertBefore(box, d);
    }
    return w;
  };

  if (mode === 'kids') { T.Screens.show('play'); }
  if (mode === 'family') { T.s.largeText = true; T.s.warm = true; T.s.simpleMenus = true; if (T.s.zoom < 1.3) T.Board.setZoom(1.3); T.Screens.applyAppearance(); T.Board.showTab('important'); }
  if (mode === 'caregiver') { T.Access.caregiverMode(); }

  /* Mystery token hooks for the helptheworld.online map: ?token=CODE or postMessage({type:'talkcards-token', code}) */
  if (params.get('token')) T.Screens.addMystery(params.get('token'), 'link');
  window.addEventListener('message', function (e) {
    var d = e.data; if (d && d.type === 'talkcards-token' && typeof d.code === 'string') T.Screens.addMystery(d.code, 'map');
  });

  /* Service worker: registered relative to this page with scope "./" so it can never control the site root. */
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !params.has('nosw')) {
    navigator.serviceWorker.register('sw.js', { scope: './' }).then(function (r) { T.swScope = r.scope; }).catch(function (e) { console.warn('SW', e); });
  }

  /* First open: welcome screen (audio starts after the first tap, because of autoplay rules) */
  if (mode !== 'caregiver') {
    if (!T.s.welcomeSeen || !T.s.firstRunDone) T.Screens.showWelcome();
  }
  document.documentElement.classList.add('ready');
  T.ready = true;
})();
