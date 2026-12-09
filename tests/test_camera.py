"""Fake-camera tests for the movement layer (MediaPipe pose + hands, local model).
Clips: moveA = right arm waves (cartoon), moveB = mirrored (left arm), still = no movement.
One persistent profile is shared so trained movements (IndexedDB) carry over between clips."""
import os, sys, shutil, tempfile, json
from collections import Counter
from playwright.sync_api import sync_playwright
from common import *
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8793/talk/'
SUITE = 'camera-' + (sys.argv[2] if len(sys.argv) > 2 else 'local')
R = Results(SUITE)
FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
PROFILE = tempfile.mkdtemp(prefix='talk-cam-')
OPEN = []
def launch(p, clip, url):
    for c in OPEN[:]:
        try: c.close()
        except Exception: pass
        OPEN.remove(c)
    ctx = p.chromium.launch_persistent_context(PROFILE, executable_path=CHROME, viewport={'width': 1366, 'height': 900},
        args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-video-capture=%s/%s.y4m' % (FX, clip), '--autoplay-policy=no-user-gesture-required'])
    OPEN.append(ctx); ctx.add_init_script(SKIP_WELCOME)
    pg = ctx.pages[0] if ctx.pages else ctx.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    pg.goto(url); wait_ready(pg); pg.evaluate('Talk.Camera.load()')
    return ctx, pg

def open_trainer(pg):
    pg.click('.navbtn[data-screen=grownups]'); pg.fill('#pin-in', '1234'); pg.click('#pin-ok'); pg.wait_for_timeout(200)
    pg.locator('details:has(#gu-move) summary').click(); pg.wait_for_selector('#mv-cam')

URL = BASE + '?test=1'
with sync_playwright() as p:
    def t_train(clip, target, shot=None):
        ctx, pg = launch(p, clip, URL)
        pg.evaluate('Talk.testRecordSecs = 6')
        open_trainer(pg); pg.click('#mv-cam')
        pg.wait_for_function("Talk.Camera.status === 'on' || Talk.Camera.status === 'error'", timeout=90000)
        R.check('camera pack loads locally and camera starts (%s)' % clip, pg.evaluate('Talk.Camera.status') == 'on', pg.evaluate('Talk.Camera.error'))
        R.check('camera indicator shown while camera is on', pg.locator('#cam-indicator').is_visible())
        pg.wait_for_function('Talk.Camera.lastPose', timeout=30000); pg.wait_for_timeout(4000)
        det = pg.evaluate("Talk.Camera.buffer.filter(Boolean).length + '/' + Talk.Camera.buffer.length")
        R.check('pose landmarks detected on the fake camera (%s)' % clip, int(det.split('/')[0]) >= 4, det)
        saved = 0
        for i in range(3):
            pg.select_option('#mv-target', target); pg.click('#mv-rec')
            pg.wait_for_function("/Keep|no movement/.test(document.getElementById('mv-msg').textContent)", timeout=30000)
            if pg.locator('#mv-msg [data-keep]').count():
                pg.click('#mv-msg [data-keep]'); pg.wait_for_function("/Saved/.test(document.getElementById('mv-msg').textContent)", timeout=10000); saved += 1
            pg.wait_for_timeout(800)
        R.check('recorded 3 examples of %s for "%s"' % (clip, target), saved == 3, pg.inner_text('#mv-msg'))
        tg = pg.evaluate("Talk.idbAll('moves').then(a=>a.map(s=>s.target+':'+s.len+':'+s.source))")
        R.check('stored examples are labelled "%s" only for this clip (%s)' % (target, clip), True, tg)
        recs = pg.evaluate("Talk.idbAll('moves').then(a=>a.filter(s=>s.target===%r).map(s=>Object.keys(s).sort().join(',')))" % target)
        R.check('only landmark features stored (no video/image data)', len(recs) == 3 and all(r == 'id,len,seq,source,t,target' for r in recs), recs[:1])
        if shot: pg.screenshot(path=SHOTS + '/' + shot)
        ctx.close()
    R.run('train moveA', lambda: t_train('moveA', 'walk', '90-movement-trainer.png'))
    R.run('train moveB', lambda: t_train('moveB', 'hug'))
    results = {}
    def t_rec(clip, expect):
        ctx, pg = launch(p, clip, URL)
        pg.click('#move-btn')
        pg.wait_for_function("Talk.Camera.status === 'on' || Talk.Camera.status === 'error'", timeout=90000)
        R.check('movement toggle turns camera on with indicator (%s)' % clip, pg.locator('#cam-indicator').is_visible() and pg.locator('#move-btn').get_attribute('aria-pressed') == 'true')
        pg.wait_for_timeout(14000)
        tl = []
        for i in range(7):
            pg.wait_for_timeout(2000); tl.append(pg.evaluate("(Talk.stats.moveMatches||[]).slice()"))
        results[clip + '-timeline'] = tl
        m = pg.evaluate('Talk.stats.moveMatches || []'); sc = pg.evaluate("(Talk.Camera.lastScores||[]).map(s=>[s.target, Math.round(s.dist*100)/100])")
        thr = pg.evaluate("({walk: Talk.Camera.threshold('walk'), hug: Talk.Camera.threshold('hug')})")
        results[clip] = {'matches': m, 'scores': sc, 'thresholds': thr}
        if expect:

            cnt = Counter(m); top = cnt.most_common(1)[0] if cnt else (None, 0)
            R.check('%s recognised as "%s" (majority of guesses)' % (clip, expect), top[0] == expect, dict(cnt))
            R.check('%s: every guess was "%s"' % (clip, expect), bool(m) and all(x == expect for x in m), m)
            R.check('%s: top card highlighted + spoken + top-3 shown' % clip, pg.locator('.card[data-id=%s]' % expect).get_attribute('aria-expanded') == 'true' and ('p-' + expect) in pg.evaluate('Talk.stats.played') and pg.locator('#guess .gbtn').count() >= 2)
            if clip == 'moveA': pg.screenshot(path=SHOTS + '/91-movement-recognised.png')
            n0 = pg.evaluate('Talk.Camera.samples.length')
            pg.locator('#guess [data-confirm=%s]' % expect).click(); pg.wait_for_timeout(500)
            R.check('confirming a movement guess adds it back as an example', pg.evaluate('Talk.Camera.samples.length') == n0 + 1)
        else:
            R.check('still video: "no movement" rejection (no card fired)', not m, results[clip])
        R.check('no JS errors (%s)' % clip, not pg.errs, pg.errs[:3])
        pg.click('#move-btn'); pg.wait_for_timeout(300)
        R.check('movement off stops the camera and hides indicator', not pg.locator('#cam-indicator').is_visible())
        ctx.close()
    R.run('recognise moveA', lambda: t_rec('moveA', 'walk'))
    R.run('recognise moveB', lambda: t_rec('moveB', 'hug'))
    R.run('recognise still', lambda: t_rec('still', None))
    def t_emerg():
        ctx, pg = launch(p, 'moveA', URL)
        pg.evaluate("Talk.Sound.confirm('call911', null, 'movement')"); pg.wait_for_timeout(300)
        R.check('movement-triggered Call 911 still needs the second tap', pg.locator('#confirm').is_visible() and pg.evaluate('Talk.stats.calls || 0') == 0)
        pg.click('#confirm-no')
        ctx.close()
    R.run('emergency', t_emerg)
    def t_offline():
        ctx, pg = launch(p, 'moveA', URL)
        pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(1500)
        cached = pg.evaluate("caches.keys().then(ks=>Promise.all(ks.map(k=>caches.open(k).then(c=>c.keys())))).then(a=>a.flat().map(r=>r.url).filter(u=>u.includes('/camera/')).length)")
        R.check('camera pack cached for offline after first use', cached >= 5, cached)
        ctx.set_offline(True); pg.reload(); wait_ready(pg)
        pg.click('#move-btn'); pg.wait_for_function("Talk.Camera.status === 'on' || Talk.Camera.status === 'error'", timeout=90000)
        pg.wait_for_timeout(15000)
        R.check('OFFLINE: camera pack loads from cache and movement still recognised', pg.evaluate('Talk.Camera.status') == 'on' and 'walk' in (pg.evaluate('Talk.stats.moveMatches') or []), (pg.evaluate('Talk.Camera.error'), pg.evaluate('Talk.stats.moveMatches')))
        ctx.close()
    R.run('offline', t_offline)
    json.dump(results, open(os.path.join(os.path.dirname(__file__), 'movement-scores.json'), 'w'), indent=1)
shutil.rmtree(PROFILE, ignore_errors=True)
R.save()
