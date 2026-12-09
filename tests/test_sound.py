"""Fake-microphone tests: train sounds, recognise them, confirm (sample added back), Dino game, hero voice.
Chrome's fake audio capture loops a WAV file; one persistent profile is shared so IndexedDB carries over."""
import os, sys, shutil, tempfile
from playwright.sync_api import sync_playwright
from common import *
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8793/talk/'
SUITE = 'sound-' + (sys.argv[2] if len(sys.argv) > 2 else 'local')
R = Results(SUITE)
FX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'fixtures')
PROFILE = tempfile.mkdtemp(prefix='talk-sound-')
SOUNDS = {'woo': 'walk', 'baba': 'bathroom', 'mmm': 'hungry'}

OPEN = []
def launch(p, wav, url):
    for c in OPEN[:]:
        try: c.close()
        except Exception: pass
        OPEN.remove(c)
    ctx = p.chromium.launch_persistent_context(PROFILE, executable_path=CHROME, viewport={'width': 1366, 'height': 900},
        args=['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--use-file-for-fake-audio-capture=%s/%s.wav' % (FX, wav), '--autoplay-policy=no-user-gesture-required'])
    OPEN.append(ctx)
    ctx.add_init_script(SKIP_WELCOME)
    pg = ctx.pages[0] if ctx.pages else ctx.new_page(); pg.errs = []
    pg.on('pageerror', lambda e: pg.errs.append(str(e)))
    pg.goto(url); wait_ready(pg)
    pg.wait_for_function('Talk.Sound.samples !== undefined'); pg.evaluate('Talk.Sound.load()')
    return ctx, pg

with sync_playwright() as p:
    # 1) train each sound 3 times through the Grown-ups trainer UI
    for wav, target in SOUNDS.items():
        def t(wav=wav, target=target):
            ctx, pg = launch(p, wav, BASE + '?test=1&nosw')
            pg.click('.navbtn[data-screen=grownups]'); pg.fill('#pin-in', '1234'); pg.click('#pin-ok'); pg.wait_for_timeout(200)
            pg.wait_for_selector('#tr-target')
            ok = 0
            for i in range(3):
                pg.select_option('#tr-target', target); pg.click('#tr-rec')
                pg.wait_for_function("/Saved|did not hear|problem/.test(document.getElementById('tr-msg').textContent)", timeout=20000)
                if 'Saved' in pg.inner_text('#tr-msg'): ok += 1
            R.check('fake mic: trainer saved 3 samples of "%s" for %s' % (wav, target), ok == 3, pg.inner_text('#tr-msg'))
            R.check('samples stored in IndexedDB on this device (MFCC frames only)', pg.evaluate("Talk.idbAll('sounds').then(a=>a.filter(s=>s.target===%r).length)" % target) == 3 and pg.evaluate("Talk.idbAll('sounds').then(a=>!a.some(s=>s.pcm))"))
            if wav == 'woo': pg.screenshot(path=SHOTS + '/80-sound-trainer.png')
            ctx.close()
        R.run('train ' + wav, t)
    # 2) recognise each sound in Talk mode
    for wav, target in SOUNDS.items():
        def t(wav=wav, target=target):
            ctx, pg = launch(p, wav, BASE + '?test=1&nosw')
            n0 = pg.evaluate('Talk.Sound.samples.length')
            g = pg.evaluate("Talk.Sound.listen().then(g => g && g.map(x => [x.target, Math.round(x.dist*100)/100, Math.round(x.conf*100)]))")
            R.check('fake mic: "%s" recognised as %s (top-3 shown)' % (wav, target), g and g[0][0] == target and len(g) == 3, g)
            R.check('top card expanded + highlighted for "%s"' % wav, pg.locator('.card[data-id=%s]' % target).get_attribute('aria-expanded') == 'true' and pg.locator('#guess .gbtn').count() == 4)
            if wav == 'woo': pg.screenshot(path=SHOTS + '/81-sound-guess.png')
            pg.locator('#guess [data-confirm=%s]' % target).click(); pg.wait_for_timeout(500)
            R.check('confirm speaks the card and adds the sample back', pg.evaluate('Talk.Sound.samples.length') == n0 + 1 and ('p-' + target) in pg.evaluate('Talk.stats.played'))
            ctx.close()
        R.run('recognise ' + wav, t)
    # 3) correct a wrong guess
    def t_correct():
        ctx, pg = launch(p, 'mmm', BASE + '?test=1&nosw')
        pg.evaluate("Talk.Sound.listen()"); pg.wait_for_selector('#guess [data-correct]', timeout=15000)
        pg.click('#guess [data-correct]'); pg.select_option('#correct-sel', 'thirsty'); pg.click('#guess [data-correct-ok]'); pg.wait_for_timeout(400)
        R.check('❌ Something else → pick the right card → sample stored for it', pg.evaluate("Talk.Sound.counts().thirsty") == 1 and 'p-thirsty' in pg.evaluate('Talk.stats.played'))
        ctx.close()
    R.run('correct', t_correct)
    # 4) numbers trained by sound
    def t_num():
        ctx, pg = launch(p, 'baba', BASE + '?test=1&nosw')
        pg.evaluate("Talk.Sound.recordForTarget('num-7','trainer')"); pg.wait_for_timeout(4000)
        R.check('numbers 1-20 are trainable targets', pg.evaluate("Talk.Sound.targets().filter(t=>/^num-/.test(t.id)).length") == 20 and pg.evaluate("Talk.Sound.counts()['num-7']") == 1)
        ctx.close()
    R.run('numbers', t_num)
    # 5) Dino game
    def t_dino():
        ctx, pg = launch(p, 'woo', BASE + '?test=1&nosw&mode=kids')
        pg.click('[data-play=dino]'); pg.wait_for_timeout(300)
        R.check('Dino asks for a card', 'Dino asks' in pg.inner_text('#dino-say'))
        pg.click('#dino-next'); pg.wait_for_timeout(200); asked = pg.inner_text('.dinocard .word'); pg.click('#dino-rec')
        pg.wait_for_function('(Talk.stats.dino||0) >= 1', timeout=20000)
        R.check('Dino records the sound, cheers (yay)', pg.evaluate('Talk.stats.sfx.yay') >= 1 and 'dino-yay' in pg.evaluate('Talk.stats.played'))
        pg.click('#dino-guess'); pg.wait_for_function("/Dino thinks/.test(document.getElementById('dino-msg').textContent)", timeout=20000)
        R.check('Dino guesses a card trained with this sound (woo = Walk earlier, %s just now)' % asked, any(x in pg.inner_text('#dino-msg') for x in (asked, 'Walk')), (asked, pg.inner_text('#dino-msg')))
        pg.screenshot(path=SHOTS + '/82-dino.png')
        ctx.close()
    R.run('dino', t_dino)
    # 6) hero voice changer + narrator
    def t_hero():
        ctx, pg = launch(p, 'woo', BASE + '?test=1&nosw&mode=kids')
        pg.click('[data-play=hero]'); pg.wait_for_timeout(200)
        pg.evaluate("Talk.Hero.record('voice')"); pg.wait_for_function('Talk.Hero.voice', timeout=20000)
        R.check('hero: voice recorded from the mic', pg.evaluate('Talk.Hero.voice.pcm.length') > 5000)
        res = {}
        for pr in ['mighty', 'rocket', 'robot', 'giant']:
            res[pr] = pg.evaluate("(async()=>{const ctx=Talk.ac(); const n0=Talk.stats.heroPlays||0; const p=Talk.Hero.playPCM(Talk.Hero.voice, %r); await new Promise(r=>setTimeout(r,200)); return (Talk.stats.heroPlays||0) > n0 && ctx.state})()" % pr)
        R.check('hero: all 4 power voices play through the WebAudio effect chain', all(v == 'running' for v in res.values()), res)
        pg.evaluate("Talk.Hero.record('line-welcome')"); pg.wait_for_function("Talk.Hero.hasLine('welcome')", timeout=20000)
        pg.evaluate("Talk.s.heroNarrator = true; Talk.s.hero.name = 'Captain Zoom'; Talk.s.hero.preset = 'rocket'"); n = pg.evaluate('Talk.stats.heroPlays')
        pg.evaluate("Talk.narrate('welcome')"); pg.wait_for_timeout(300)
        R.check('hero: recorded line becomes the narrator', pg.evaluate('Talk.stats.heroPlays') == n + 1 and 'Captain Zoom' in pg.inner_text('#captions'))
        pg.evaluate("Talk.narrate('how-everyday')"); pg.wait_for_timeout(500)
        st = pg.evaluate("({pp: Talk.player.preservesPitch, rate: Talk.player.playbackRate, paused: Talk.player.paused, t: Talk.player.currentTime, routed: Talk.Hero.routed})")
        R.check('hero: other narration uses the hero voice style (pitch up + effect chain) and plays', st['pp'] is False and abs(st['rate'] - 1.3) < 0.01 and st['routed'] and st['t'] > 0, st)
        ch = pg.evaluate("(async()=>{const a=new Audio('audio/how-everyday.mp3'); a.preservesPitch=false; a.playbackRate=1.3; const c=Talk.ac(); Talk.Hero.chain(c,'rocket',c.createMediaElementSource(a)).connect(c.destination); await a.play(); const r=[]; for(let i=0;i<4;i++){await new Promise(x=>setTimeout(x,300)); r.push(a.currentTime)} a.pause(); return r})()")
        R.check('hero: effect chain passes narration audio through in real time', ch[-1] > ch[0] and ch[-1] > 0.5, ch)
        R.check('no JS errors (sound)', not pg.errs, pg.errs[:3])
        ctx.close()
    R.run('hero', t_hero)
shutil.rmtree(PROFILE, ignore_errors=True)
R.save()
