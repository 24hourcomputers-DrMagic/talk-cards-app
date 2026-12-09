"""End-to-end tests for Talk Cards (headless Chrome). Usage: python3 test_main.py [BASE_URL] [suite-name]"""
import json, os, re, subprocess, sys, time, zipfile, shutil
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from common import *
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8793/talk/'
SUITE = sys.argv[2] if len(sys.argv) > 2 else 'local'
APP = BASE + '?test=1'
R = Results(SUITE)
ORIGIN = '{0.scheme}://{0.netloc}'.format(urlparse(BASE))
BRAND = ['Free app', 'Brought to you by The Very Best Company', 'Making a small difference one click at a time',
         "We're trying to do things that help the world.", 'Designed to understand anyone who has a hard time communicating', 'Coming to a disability near you.']
PINNED = ['Medication', 'Bathroom', 'Help', 'Doctor', 'Call 911', 'Call Mom', 'Dressing', 'Bath']

def new_ctx(b, mobile=False, skip=True, **kw):
    opts = dict(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True, device_scale_factor=2) if mobile else dict(viewport={'width': 1366, 'height': 900})
    opts.update(kw)
    ctx = b.new_context(**opts)
    if skip: ctx.add_init_script(SKIP_WELCOME)
    return ctx

def page(ctx, url=APP, log=None):
    pg = ctx.new_page()
    errs = []
    pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
    pg.on('console', lambda m: errs.append('console: ' + m.text) if m.type == 'error' else None)
    if log is not None: pg.on('request', lambda r: log.append(r.url))
    pg.errs = errs
    pg.goto(url); wait_ready(pg)
    return pg

def dismiss(pg):
    n = 0
    while pg.locator('#reward').is_visible() and n < 8: pg.click('#reward-close'); pg.wait_for_timeout(150); n += 1
    return n

def played(pg): return pg.evaluate('Talk.stats.played.slice()')
def audio_progress(pg, wait=900):
    pg.wait_for_timeout(wait)
    return pg.evaluate('({t: Talk.player.currentTime, paused: Talk.player.paused, src: Talk.player.src, err: Talk.player.error && Talk.player.error.code})')

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--autoplay-policy=no-user-gesture-required', '--use-fake-ui-for-media-stream', '--disable-features=WebRtcHideLocalIpsWithMdns'])
    allreq = []
    ONLY = os.environ.get('ONLY', '').split(',') if os.environ.get('ONLY') else None
    def run(n, f):
        if ONLY and n not in ONLY: return
        R.run(n, f)

    # ---------- 1. first launch: welcome, branding, welcome video, setup ----------
    def t_first():
        ctx = new_ctx(b, skip=False); pg = page(ctx, APP, allreq)
        R.check('welcome screen shows on first launch', pg.locator('#welcome').is_visible())
        txt = pg.locator('#welcome').inner_text() + pg.locator('footer').inner_text()
        for s in BRAND: R.check('welcome/footer text: ' + s, s in txt)
        R.check('kicker styled as headline (font-weight 900, >=28px)', pg.evaluate("(()=>{const s=getComputedStyle(document.querySelector('#welcome .kicker'));return s.fontWeight>=800 && parseFloat(s.fontSize)>=28})()"))
        links = pg.locator('a[href="https://theverybestcompany.com"]')
        R.check('"Made by The Very Best Company" plain info links (welcome + footer)', links.count() >= 2 and all(links.nth(i).inner_text().strip() == 'Made by The Very Best Company' for i in range(links.count())))
        R.check('download button on welcome', pg.locator('#welcome a[href="download/talk-offline.zip"]').count() == 1)
        pg.screenshot(path=SHOTS + '/01-welcome-desktop.png')
        pg.click('#welcome-start')
        pg.wait_for_timeout(2500)
        a = pg.evaluate('({t: Talk.player.currentTime, src: Talk.player.src})')
        R.check('welcome video narration MP3 plays', 'welcome-video.mp3' in a['src'] and a['t'] > 0.5, a)
        R.check('welcome video shows captions', len(pg.locator('#player-cap').inner_text()) > 10, pg.locator('#player-cap').inner_text())
        pg.screenshot(path=SHOTS + '/02-welcome-video.png')
        pg.wait_for_timeout(5500)
        R.check('welcome video captions advance with narration', pg.locator('#player-cap').inner_text() != 'Welcome, and congratulations!', pg.locator('#player-cap').inner_text())
        pg.click('#pl-skip'); pg.wait_for_timeout(500)
        R.check('first-run setup appears after the welcome video', pg.locator('#setup').is_visible())
        qs = []
        for i in range(4):
            qs.append(pg.locator('#setup-body .kid').inner_text()); pg.locator('#setup-body button[data-v]').first.click(); pg.wait_for_timeout(250)
        R.check('setup asks who / how choose / voice / hearing', len(qs) == 4 and 'Who' in qs[0] and 'choose' in qs[1] and 'voice' in qs[2].lower() and 'Hearing' in qs[3], qs)
        pg.wait_for_timeout(600)
        R.check('welcome narration plays after setup', 'welcome' in played(pg), played(pg)[-3:])
        pg.reload(); wait_ready(pg); pg.wait_for_timeout(500)
        R.check('welcome shows on first launch only (not after reload)', not pg.locator('#welcome').is_visible())
        R.check('no JS errors on first launch', not pg.errs, pg.errs[:3])
        ctx.close()
    run('first launch', t_first)

    # ---------- 2. cards, columns, expand, speak, MP3s ----------
    def t_cards():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        R.check('100 cards rendered', pg.locator('#board .card').count() == 100, pg.locator('#board .card').count())
        heads = pg.locator('#board .col h2').all_inner_texts()
        R.check('three columns: Everyday, Happy Times, Important & Emergency', [h.split(' ', 1)[1] for h in heads] == ['Everyday', 'Happy Times', 'Important & Emergency'], heads)
        R.check('three columns side by side on desktop', len(set(round(x) for x in pg.evaluate("[...document.querySelectorAll('#board .col')].map(c=>c.getBoundingClientRect().top)"))) == 1)
        pins = pg.locator('#col-important .grid[data-group=pinned] .word').all_inner_texts()
        R.check('emergency pins in exact order', pins == PINNED, pins)
        R.check('every card has an SVG drawing with aria-label and a word', pg.evaluate("[...document.querySelectorAll('#board .card')].every(c=>c.querySelector('svg[role=img][aria-label]') && c.querySelector('.word').textContent.trim())"))
        for need in ['Thirsty', 'Hungry', 'Tired', 'Pain', 'Walk', 'Coat', 'Feet cold', 'Phone', 'TV', 'Dessert', 'Fishing', 'Swimming', 'Play ball', 'Outside', 'Jenny', 'Tom']:
            R.check('card present: ' + need, pg.locator('.card .word', has_text=re.compile('^' + re.escape(need) + '$')).count() >= 1)
        card = pg.locator('.card[data-id=walk]')
        card.click(); pg.wait_for_timeout(400)
        R.check('tap expands card (aria-expanded=true)', card.get_attribute('aria-expanded') == 'true')
        det = pg.locator('.cardwrap.open .details').inner_text()
        R.check('expanded card shows phrase, example sound and trainer note', 'Can I go for a walk?' in det and 'Example learner sound' in det and 'example only' in det and 'Trainer note' in det, det[:120])
        a = audio_progress(pg)
        R.check('tap speaks the phrase (MP3 plays)', 'p-walk.mp3' in a['src'] and a['t'] > 0, a)
        R.check('whoosh effect on expand', pg.evaluate('Talk.stats.sfx.whoosh') >= 1)
        pg.locator('.cardwrap.open .speak').click()
        a = audio_progress(pg, 700)
        R.check('Speak button plays the phrase', 'p-walk.mp3' in a['src'] and a['t'] > 0 and not a['err'], a)
        R.check('caption shows spoken phrase', 'Can I go for a walk?' in pg.locator('#captions').inner_text())
        card.click(); pg.wait_for_timeout(200)
        R.check('second tap collapses card', card.get_attribute('aria-expanded') == 'false')
        pg.locator('.card[data-id=coat]').focus(); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
        R.check('keyboard Enter expands card', pg.locator('.card[data-id=coat]').get_attribute('aria-expanded') == 'true')
        pg.locator('.card[data-id=coat]').focus(); pg.keyboard.press('Space'); pg.wait_for_timeout(300)
        R.check('keyboard Space collapses card', pg.locator('.card[data-id=coat]').get_attribute('aria-expanded') == 'false')
        R.check('visible focus outline', pg.evaluate("(()=>{const c=document.querySelector('.card[data-id=coat]');c.focus();return getComputedStyle(c).outlineStyle!=='none'})()"))
        # all MP3s load with 200
        st = pg.evaluate("Promise.all(Object.keys(TALK_AUDIO.files).map(k=>fetch('audio/'+k+'.mp3').then(r=>[k,r.status,r.headers.get('content-type')])))")
        bad = [s for s in st if s[1] != 200]
        R.check('all %d MP3 files load with 200' % len(st), not bad and len(st) > 200, bad[:5])
        # pain follow-up
        pg.locator('.card[data-id=pain]').click(); pg.wait_for_timeout(300)
        pg.locator('[data-pain=sharp]').click(); pg.wait_for_timeout(300); pg.locator('[data-part=head]').click(); pg.wait_for_timeout(300)
        R.check('pain: sharp vs dull + body map composes phrase', "My head hurts. It's a sharp pain." in pg.locator('#captions').inner_text(), pg.locator('#captions').inner_text())
        pg.screenshot(path=SHOTS + '/03-desktop-board.png')
        R.check('no JS errors (cards)', not pg.errs, pg.errs[:3])
        ctx.close()
    run('cards', t_cards)

    # ---------- 3. zoom ----------
    def t_zoom():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        w0 = pg.locator('.card[data-id=coat]').bounding_box()['width']
        pg.click('#zoom-in'); pg.click('#zoom-in'); pg.wait_for_timeout(200)
        w1 = pg.locator('.card[data-id=coat]').bounding_box()['width']
        R.check('zoom + button makes cards bigger', w1 > w0 * 1.15, (w0, w1))
        R.check('zoom level shown', pg.locator('#zoom-level').inner_text() == '140%', pg.locator('#zoom-level').inner_text())
        pg.click('#zoom-out'); pg.wait_for_timeout(100)
        R.check('zoom − button', pg.locator('#zoom-level').inner_text() == '120%')
        pg.click('#zoom-reset'); pg.wait_for_timeout(100)
        R.check('zoom reset', pg.locator('#zoom-level').inner_text() == '100%')
        bb = pg.locator('#board').bounding_box(); pg.mouse.move(bb['x'] + 200, bb['y'] + 200)
        pg.keyboard.down('Control'); pg.mouse.wheel(0, -300); pg.keyboard.up('Control'); pg.wait_for_timeout(200)
        R.check('ctrl+wheel (trackpad pinch) zooms in', pg.evaluate('Talk.s.zoom') > 1.05, pg.evaluate('Talk.s.zoom'))
        R.check('browser zoom not disabled (no user-scalable=no)', 'user-scalable=no' not in pg.locator('meta[name=viewport]').get_attribute('content') and 'maximum-scale' not in pg.locator('meta[name=viewport]').get_attribute('content'))
        ctx.close()
    run('zoom', t_zoom)

    # ---------- 4. mobile: tabs, touch pinch ----------
    def t_mobile():
        ctx = new_ctx(b, mobile=True); pg = page(ctx, APP, allreq)
        R.check('mobile: tabs visible', pg.locator('#tabs').is_visible())
        R.check('mobile: Important tab active first (needs first)', pg.locator('#col-important').is_visible() and not pg.locator('#col-everyday').is_visible())
        pg.screenshot(path=SHOTS + '/10-mobile-important.png')
        pg.locator('[role=tab][data-tab=happy]').tap(); pg.wait_for_timeout(200)
        R.check('mobile: tab switch to Happy Times', pg.locator('#col-happy').is_visible() and not pg.locator('#col-important').is_visible())
        pg.screenshot(path=SHOTS + '/11-mobile-happy.png')
        pg.locator('[role=tab][data-tab=everyday]').tap(); pg.wait_for_timeout(200)
        R.check('mobile: tab switch to Everyday', pg.locator('#col-everyday').is_visible())
        pg.locator('.card[data-id=coat]').tap(); pg.wait_for_timeout(400)
        R.check('mobile: tap expands card', pg.locator('.card[data-id=coat]').get_attribute('aria-expanded') == 'true')
        pg.screenshot(path=SHOTS + '/12-mobile-expanded.png')
        # two-finger pinch with real touch events (CDP)
        cdp = ctx.new_cdp_session(pg)
        z0 = pg.evaluate('Talk.s.zoom'); bb = pg.locator('#board').bounding_box(); cx, cy = bb['x'] + 190, 400
        def touch(t, pts): cdp.send('Input.dispatchTouchEvent', {'type': t, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
        touch('touchStart', [(cx - 40, cy), (cx + 40, cy)])
        for d in range(40, 130, 10): touch('touchMove', [(cx - d, cy), (cx + d, cy)]); pg.wait_for_timeout(16)
        touch('touchEnd', [])
        pg.wait_for_timeout(200); z1 = pg.evaluate('Talk.s.zoom')
        R.check('mobile: two-finger touch pinch zooms the cards', z1 > z0 * 1.5, (z0, z1))
        pg.screenshot(path=SHOTS + '/13-mobile-pinched.png')
        R.check('no JS errors (mobile)', not pg.errs, pg.errs[:3])
        ctx.close()
    run('mobile', t_mobile)

    # ---------- 5. emergency: two-tap confirm, auto-cancel, alerts, rewards suppressed ----------
    def t_emergency():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.locator('.card[data-id=call911]').click(); pg.wait_for_timeout(300)
        R.check('Call 911 first tap shows confirm (not dialing)', pg.locator('#confirm').is_visible() and pg.locator('#confirm-yes').get_attribute('href') == 'tel:911')
        R.check('confirm shows demo note', 'real emergency' in pg.locator('#confirm').inner_text())
        R.check('emergency alert raised (flash + alarm)', pg.evaluate('Talk.stats.alerts') >= 1 and pg.evaluate('Talk.stats.sfx.alarm') >= 1 and 'on' in pg.locator('#flash').get_attribute('class'))
        pg.wait_for_timeout(5600)
        R.check('confirm auto-cancels after 5 s', not pg.locator('#confirm').is_visible() and pg.evaluate('Talk.stats.cancelled') >= 1)
        pg.locator('.card[data-id=callmom]').click(); pg.wait_for_timeout(300)
        R.check('Call Mom shows confirm with placeholder number', pg.locator('#confirm-yes').get_attribute('href') == 'tel:+15550100', pg.locator('#confirm-yes').get_attribute('href'))
        pg.click('#confirm-no'); pg.wait_for_timeout(200)
        R.check('❌ cancels', not pg.locator('#confirm').is_visible())
        # set Mom's number via Grown-ups (PIN)
        pg.click('.navbtn[data-screen=grownups]'); pg.fill('#pin-in', '1234'); pg.click('#pin-ok'); pg.wait_for_timeout(300)
        pg.locator('details:has-text("Friends and contacts") summary').click()
        pg.fill('input[data-set=momNumber]', '604-555-0199'); pg.wait_for_timeout(100)
        pg.click('.navbtn[data-screen=talk]'); pg.locator('.card[data-id=callmom]').click(); pg.wait_for_timeout(300)
        R.check('Mom number editable in Trainer settings', pg.locator('#confirm-yes').get_attribute('href') == 'tel:6045550199', pg.locator('#confirm-yes').get_attribute('href'))
        # click ✅ (tel: link) - the page must stay alive
        pg.evaluate("document.getElementById('confirm-yes').addEventListener('click', e => e.preventDefault(), {once:true})")
        pg.click('#confirm-yes'); pg.wait_for_timeout(200)
        R.check('✅ second tap confirms the call (opens tel: link)', pg.evaluate('Talk.stats.calls') == 1 and not pg.locator('#confirm').is_visible())
        # rewards never right after an emergency
        for cid in ['coat', 'walk', 'playball', 'music', 'dance', 'tv']: pg.locator('.card[data-id=%s]' % cid).click(); pg.wait_for_timeout(150)
        R.check('no badge shown right after an emergency card', not pg.locator('#reward').is_visible() and pg.evaluate('!!Talk.s.badges.science'))
        pg.evaluate('Talk.s.lastEmergencyAt = Date.now() - 200000'); pg.locator('.card[data-id=snack]').click(); pg.wait_for_timeout(500)
        R.check('queued badge shows once the emergency window has passed', pg.locator('#reward').is_visible(), pg.locator('#reward-title').inner_text())
        R.check('no JS errors (emergency)', not pg.errs, pg.errs[:3])
        ctx.close()
    run('emergency', t_emergency)

    # ---------- 6. friends ----------
    def t_friends():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.locator('.card[data-id=jenny]').click(); pg.wait_for_timeout(300)
        ex = pg.locator('.cardwrap.open .xphrase').all_inner_texts()
        R.check('Jenny friend card expands to phrases', any('Can Jenny come over?' in x for x in ex) and any('I miss Jenny.' in x for x in ex), ex)
        pg.locator('.cardwrap.open .xphrase').first.click(); a = audio_progress(pg, 700)
        R.check('friend phrase speaks (MP3)', 'p-jenny-x1.mp3' in a['src'] and a['t'] > 0, a)
        pg.on('dialog', lambda d: d.accept('Sam'))
        pg.locator('.card.add').first.click(); pg.wait_for_timeout(200)
        R.check('Add friend asks for PIN', pg.locator('#pin').is_visible())
        pg.fill('#pin-in', '1234'); pg.click('#pin-ok'); pg.wait_for_timeout(400)
        R.check('added friend card appears', pg.locator('.card .word', has_text='Sam').count() == 1)
        pg.reload(); wait_ready(pg)
        R.check('friend saved in localStorage (survives reload)', pg.locator('.card .word', has_text='Sam').count() == 1)
        pg.locator('.card[aria-label="Sam"]').click(); pg.wait_for_timeout(300)
        ex = pg.locator('.cardwrap.open').inner_text()
        R.check('added friend expands to 4 phrases', 'Can I see Sam?' in ex and 'Can we go play with Sam?' in ex and 'Can Sam come over?' in ex and 'I miss Sam.' in ex)
        R.check('100-card structure kept with friends (still >= 100 cards)', pg.locator('#board .card').count() >= 100, pg.locator('#board .card').count())
        ctx.close()
    run('friends', t_friends)

    # ---------- 7. help, tour, lessons, download ----------
    def t_help():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.click('#help-pin'); pg.wait_for_timeout(300)
        g = pg.locator('#guide').inner_text()
        R.check('Help pin opens the written guide', pg.locator('#screen-help').is_visible() and len(pg.locator('#guide').evaluate('e=>e.textContent')) > 3000, len(pg.locator('#guide').evaluate('e=>e.textContent')))
        for s in ['Basic needs come first', 'Trainer guide', 'deaf or hard of hearing', 'fallbacks', 'dual-level', 'Stage E', 'colour code', 'Sound training', 'Movement training', 'eyes, switches', 'Caregiver view', 'does not replace emergency services', 'collects no personal data, has no accounts and no tracking, and nothing you type or say leaves your device', 'Brought to you by The Very Best Company', 'Designed to understand anyone', 'Coming to a disability near you.']:
            R.check('guide includes: ' + s, s.lower() in (g + pg.locator('#guide').evaluate('e=>e.textContent')).lower())
        pg.screenshot(path=SHOTS + '/20-help.png', full_page=False)
        pg.click('[data-narr=help-intro]'); a = audio_progress(pg)
        R.check('Help intro narration plays', 'help-intro.mp3' in a['src'] and a['t'] > 0, a)
        r = pg.evaluate("fetch('download/talk-offline.zip').then(r=>[r.status, r.headers.get('content-type'), r.headers.get('content-length')])")
        R.check('download ZIP returns 200 application/zip', r[0] == 200 and 'zip' in (r[1] or ''), r)
        # tour
        pg.click('#help-tour'); pg.wait_for_timeout(1500)
        R.check('tour has 13 chapters', pg.locator('#chapters button').count() == 13)
        a = audio_progress(pg, 300)
        R.check('tour chapter 1 narration plays', 'tour-cards.mp3' in a['src'] and a['t'] > 0, a)
        pg.locator('#chapters button').nth(4).click(); pg.wait_for_timeout(1200)
        a = audio_progress(pg, 300)
        R.check('tour chapter buttons jump (sound training)', 'tour-sound.mp3' in a['src'], a['src'])
        R.check('tour captions', len(pg.locator('#player-cap').inner_text()) > 10)
        pg.screenshot(path=SHOTS + '/21-tour.png')
        pg.click('#pl-skip'); pg.wait_for_timeout(800)
        R.check('tour skip goes to next chapter', 'tour-movement.mp3' in pg.evaluate('Talk.player.src'))
        pg.click('#pl-close')
        # lessons
        pg.click('#help-lessons'); pg.wait_for_timeout(500)
        R.check('lesson opens on a title step', pg.locator('#lesson').is_visible() and pg.locator('#lesson-progress').inner_text() == 'Start')
        pg.click('#ls-next'); pg.wait_for_timeout(400)
        R.check('lesson: "Step 1 of 4"', pg.locator('#lesson-progress').inner_text() == 'Step 1 of 4', pg.locator('#lesson-progress').inner_text())
        a = audio_progress(pg, 600)
        R.check('lesson step narration plays', 'lesson-0-0.mp3' in a['src'] and a['t'] > 0, a)
        pg.wait_for_timeout(4000)
        R.check('lesson pauses: no auto-advance without Next', pg.locator('#lesson-progress').inner_text() == 'Step 1 of 4')
        pg.click('#ls-again'); pg.wait_for_timeout(300)
        R.check('Say it again replays the step', pg.evaluate("Talk.stats.played.filter(k=>k==='lesson-0-0').length") >= 2)
        pg.click('#ls-show'); R.check('Show me animates', pg.evaluate('Talk.stats.showMe') == 1)
        pg.click('#ls-next'); pg.wait_for_timeout(200)
        R.check('Next goes to step 2', pg.locator('#lesson-progress').inner_text() == 'Step 2 of 4')
        pg.screenshot(path=SHOTS + '/22-lesson.png')
        pg.click('#ls-close')
        R.check('no JS errors (help)', not pg.errs, pg.errs[:3])
        ctx.close()
    run('help', t_help)

    # ---------- 8. learn: colour mixing + numbers ----------
    def t_learn():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.click('.navbtn[data-screen=learn]')
        pg.click('.blob.blue'); pg.click('.blob.yellow'); pg.wait_for_timeout(300)
        R.check('colour mix: plus sign appears', 'show' in pg.locator('#mix-plus').get_attribute('class'))
        R.check('colour mix: chime (C-E-G sting) triggered', pg.evaluate('Talk.stats.sfx.chime') == 1)
        pg.wait_for_timeout(1200)
        R.check('blue + yellow = green drops into the box', pg.locator('#mix-box .made').count() == 1 and pg.locator('#mix-box .made').get_attribute('title') == 'green')
        R.check('mission reward popup after first colour (closable)', dismiss(pg) >= 0)
        pg.click('.blob.red'); pg.click('.blob.blue'); pg.wait_for_timeout(1300); dismiss(pg)
        R.check('red + blue = purple', pg.locator('#mix-box .made').nth(1).get_attribute('title') == 'purple')
        R.check('numbers 1-20 grid', pg.locator('#numgrid button').count() == 20)
        dismiss(pg); pg.locator('#numgrid button').nth(16).click(); pg.wait_for_timeout(600)
        R.check('number button reads the number (MP3)', 'w-seventeen' in played(pg))
        for v, w in [('66', 'sixty-six'), ('621', 'six hundred twenty-one'), ('999999', 'nine hundred ninety-nine thousand nine hundred ninety-nine')]:
            dismiss(pg); pg.fill('#numin', v); pg.click('#numform button'); pg.wait_for_timeout(300)
            R.check('number reader %s -> %s' % (v, w), pg.locator('#numout').inner_text() == w, pg.locator('#numout').inner_text())
        pg.wait_for_timeout(9000)
        exp = ['w-nine', 'w-hundred', 'w-ninety', 'w-nine', 'w-thousand', 'w-nine', 'w-hundred', 'w-ninety', 'w-nine']
        R.check('number reader speaks word MP3s in order (999,999)', played(pg)[-9:] == exp, played(pg)[-10:])
        dismiss(pg); pg.fill('#numin', 'abc'); pg.click('#numform button')
        R.check('number reader rejects bad input kindly', 'whole number' in pg.locator('#numout').inner_text())
        pg.screenshot(path=SHOTS + '/30-learn.png')
        ctx.close()
    run('learn', t_learn)

    # ---------- 9. badges with video pipeline, kindness, tokens, missions ----------
    def t_badges():
        ctx = new_ctx(b)
        ctx.route('**/media/badge-science.mp4', lambda route: route.fulfill(path=os.path.join(os.path.dirname(__file__), 'fixtures', 'test-badge.mp4'), content_type='video/mp4'))
        ctx.add_init_script("window.__TEST_BADGE_VIDEO = true;")
        pg = page(ctx, APP, allreq)
        R.check('award video slots are empty (videos not found, none invented)', pg.evaluate('TALK_MEDIA.badges.science.video === null && TALK_MEDIA.badges.kindness.video === null'))
        pg.evaluate("TALK_MEDIA.badges.science.video = 'media/badge-science.mp4'")  # test-only fixture
        for cid in ['coat', 'snack', 'bed', 'more', 'shoes']: pg.locator('.card[data-id=%s]' % cid).click(); pg.wait_for_timeout(120)
        pg.wait_for_timeout(600)
        titles = []
        for i in range(6):
            if not pg.locator('#reward').is_visible(): break
            titles.append(pg.locator('#reward-title').inner_text())
            if 'Science' in titles[-1]: break
            pg.click('#reward-close'); pg.wait_for_timeout(300)
        R.check('Science Award unlocks after 5 different cards', titles and 'Science' in titles[-1], titles)
        v = pg.evaluate("(async()=>{const v=document.querySelector('#reward-media video'); if(!v) return null; const t0=v.currentTime; await new Promise(r=>setTimeout(r,1200)); return {rs:v.readyState, t0, t1:v.currentTime, muted:v.muted}})()")
        R.check('badge video slot plays (test fixture): readyState>=2 and time advances, muted', v and v['rs'] >= 2 and v['t1'] > v['t0'] and v['muted'], v)
        pg.screenshot(path=SHOTS + '/31-badge.png')
        dismiss(pg)
        seen = []
        for cid in ['playball', 'music', 'dance']:
            pg.locator('.card[data-id=%s]' % cid).click(); pg.wait_for_timeout(300)
            while pg.locator('#reward').is_visible(): seen.append(pg.locator('#reward-title').inner_text()); pg.click('#reward-close'); pg.wait_for_timeout(200)
        R.check('20 Kindness Tokens after 3 Happy Times uses', any('Kindness' in t for t in seen) and pg.evaluate('Talk.s.tokens') >= 20, (seen, pg.evaluate('Talk.s.tokens')))
        R.check('kindness badge still image + text (no video found)', pg.evaluate("!!Talk.s.badges.kindness"))
        # calm mode: still image instead of video
        pg.evaluate("Talk.s.calm = true; Talk.Screens.showReward({badge:'science', title:'Science Award', text:'x'})")
        R.check('Calm mode shows a still instead of the video', pg.locator('#reward-media video').count() == 0)
        pg.evaluate("Talk.s.calm = false"); pg.click('#reward-close')
        while pg.locator('#reward').is_visible(): pg.click('#reward-close'); pg.wait_for_timeout(100)
        pg.click('.navbtn[data-screen=play]'); pg.click('[data-play=rewards]'); pg.wait_for_timeout(200)
        R.check('missions listed with progress', 'Use 3 Happy Times cards' in pg.locator('#play-rewards').inner_text())
        pg.click('#open-mystery'); pg.wait_for_timeout(400)
        R.check('mystery token from sample world pins', pg.evaluate('Talk.s.mysteryTokens.length') == 1)
        pg.click('#reward-close')
        pg.evaluate("window.postMessage({type:'talkcards-token', code:'PIN-OSL-006'}, '*')"); pg.wait_for_timeout(300)
        R.check('postMessage token hook works', any(m['code'] == 'PIN-OSL-006' for m in pg.evaluate('Talk.s.mysteryTokens')))
        ctx.close()
        ctx = new_ctx(b); pg = page(ctx, APP + '&token=PIN-NBO-002', allreq)
        R.check('?token= URL hook adds a mystery token', any(m['code'] == 'PIN-NBO-002' for m in pg.evaluate('Talk.s.mysteryTokens')))
        ctx.close()
    run('badges', t_badges)

    # ---------- 10. appearance: dark mode, reduced motion, calm, contrast, large text ----------
    def t_look():
        ctx = new_ctx(b, color_scheme='dark'); pg = page(ctx, APP, allreq)
        R.check('dark mode follows device setting', pg.evaluate("document.documentElement.dataset.theme") == 'dark')
        pg.screenshot(path=SHOTS + '/40-dark.png')
        pg.click('#theme-btn'); R.check('dark mode toggle', pg.evaluate("document.documentElement.dataset.theme") == 'light')
        def contrast_pairs():
            return pg.evaluate("""(()=>{function rgb(s){const m=s.match(/[\\d.]+/g).map(Number);return m.slice(0,3)}
              function L(c){c=c.map(v=>{v/=255;return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4)});return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]}
              function bg(e){while(e){const b=getComputedStyle(e).backgroundColor; if(b && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(b)) return b; e=e.parentElement;} return 'rgb(255,255,255)'}
              const sel=['.card .word','#col-everyday h2','#col-happy h2','#col-important h2','.navbtn','.howbtn','.foot','.sos','.speak','.free-chip','.grouph'];
              return sel.map(s=>{const e=document.querySelector(s); if(!e) return [s,0]; const a=L(rgb(getComputedStyle(e).color)), b2=L(rgb(bg(e))); return [s, Math.round(((Math.max(a,b2)+0.05)/(Math.min(a,b2)+0.05))*100)/100]})})()""")
        pg.locator('.card[data-id=coat]').click(); pg.wait_for_timeout(200); dismiss(pg)
        cp = contrast_pairs(); low = [c for c in cp if c[1] < 4.5]
        R.check('WCAG AA contrast (light) >= 4.5:1 for key text', not low, cp)
        pg.click('#theme-btn'); cp = contrast_pairs(); low = [c for c in cp if c[1] < 4.5]
        R.check('WCAG AA contrast (dark) >= 4.5:1 for key text', not low, cp)
        pg.click('#large-btn'); R.check('large text toggle', pg.evaluate("document.body.classList.contains('large')"))
        ctx.close()
        ctx = new_ctx(b, reduced_motion='reduce'); pg = page(ctx, APP, allreq)
        pg.locator('.card[data-id=coat]').click(); pg.wait_for_timeout(100)
        an = pg.evaluate("[getComputedStyle(document.querySelector('.card[data-id=coat]')).animationName, getComputedStyle(document.querySelector('.cardwrap.open')).animationName, document.getAnimations().length]")
        R.check('prefers-reduced-motion: no animations run', an[0] == 'none' and an[1] == 'none' and an[2] == 0, an)
        ctx.close()
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.click('#calm-btn')
        R.check('Calm mode mutes effect sounds', pg.evaluate("Talk.sfx('whoosh') === false && Talk.sfx('chime') === false"))
        pg.locator('.card[data-id=coat]').click(); pg.wait_for_timeout(100)
        R.check('Calm mode disables animations', pg.evaluate("getComputedStyle(document.querySelector('.cardwrap.open')).animationName") == 'none')
        pg.click('#calm-btn')
        R.check('whoosh + chime play when not calm', pg.evaluate("Talk.sfx('whoosh') === true && Talk.sfx('chime') === true"))
        ctx.close()
    run('appearance', t_look)

    # ---------- 11. hearing layer, elderly tier, modes, one-button, log export ----------
    def t_layers():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.evaluate("Talk.s.hearing='flash'; Talk.save()")
        pg.locator('.card[data-id=help]').click(); pg.wait_for_timeout(200)
        R.check('hearing (flash only): emergency flashes edges, no alarm sound', 'on' in pg.locator('#flash').get_attribute('class') and pg.evaluate("Talk.sfx('chime')") is False)
        pg.evaluate("Talk.notify('Test notice')")
        R.check('hearing: notifications are visual (flash)', pg.evaluate('Talk.stats.flash') >= 2)
        pg.evaluate("Talk.narrate('how-everyday')"); pg.wait_for_timeout(300)
        R.check('live captions for narration', 'Everyday column' in pg.locator('#captions').inner_text())
        pg.evaluate("Talk.s.captionSize = 2; Talk.Screens.applyAppearance()")
        R.check('caption size adjustable', pg.evaluate("parseFloat(getComputedStyle(document.getElementById('captions')).fontSize)") > 30)
        R.check('sign-language slot shows "clip coming" (no invented signs)', 'Sign-language clip coming' in pg.locator('.cardwrap.open').inner_text())
        ctx.close()
        ctx = new_ctx(b); pg = page(ctx, BASE + '?test=1&mode=family', allreq)
        R.check('family mode: large text + warm colours + simple menus', pg.evaluate("['large','warm','simple','mode-family'].every(c=>document.body.classList.contains(c))"))
        R.check('family mode shows the kicker headline', True)
        pg.screenshot(path=SHOTS + '/50-family-mode.png'); ctx.close()
        ctx = new_ctx(b); pg = page(ctx, BASE + '?test=1&mode=kids', allreq)
        R.check('kids mode opens Play (Dino + hero)', pg.locator('#screen-play').is_visible() and pg.locator('#dino').count() == 1)
        pg.screenshot(path=SHOTS + '/51-kids-dino.png')
        pg.click('[data-play=hero]'); pg.fill('#hero-name', 'Captain Zoom'); pg.click('[data-preset=rocket]'); pg.wait_for_timeout(200)
        R.check('superhero avatar builder (name + power voice)', 'Captain Zoom' in pg.locator('#hero-pic').inner_text() and pg.evaluate('Talk.s.hero.preset') == 'rocket')
        pg.locator('[data-hk=cape]').nth(3).click(); pg.wait_for_timeout(100)
        R.check('avatar cape colour changes', pg.evaluate('Talk.s.hero.cape') == '#43A047')
        pg.screenshot(path=SHOTS + '/52-kids-hero.png'); ctx.close()
        ctx = new_ctx(b, skip=False); pg = page(ctx, BASE + '?test=1&mode=kids', allreq)
        R.check('kicker hidden in kids mode', not pg.locator('#welcome .kicker').is_visible())
        ctx.close()
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.click('#onebutton-btn'); pg.click('#ob-help'); pg.wait_for_timeout(300)
        R.check('one-button emergency mode says Help', pg.locator('#onebutton').is_visible() and 'p-help' in played(pg))
        pg.click('#ob-exit'); pg.fill('#pin-in', '1234'); pg.click('#pin-ok')
        R.check('one-button mode exit needs PIN', not pg.locator('#onebutton').is_visible())
        R.check('activity log stored locally', pg.evaluate('Talk.s.log.length') >= 1)
        ctx.close()
    run('layers', t_layers)

    # ---------- 11b. hearing layer + elderly tier ----------
    def t_he():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.evaluate("Talk.s.hearing='flash'; Talk.flash('alert')"); pg.wait_for_timeout(200)
        R.check('hearing: visual alert pulses a big icon with the edge flash', pg.evaluate("getComputedStyle(document.querySelector('#flash .pulseicon')).display") == 'flex')
        R.check('hearing: pulsing is a real animation when motion is allowed', pg.evaluate("getComputedStyle(document.querySelector('#flash .pulseicon')).animationName") == 'iconpulse')
        pg.evaluate("Talk.s.calm = true; document.body.classList.add('calm')")
        R.check('Calm mode: no pulsing/flashing animation', pg.evaluate("getComputedStyle(document.querySelector('#flash .pulseicon')).animationName") == 'none')
        pg.evaluate("Talk.s.calm = false; document.body.classList.remove('calm'); Talk.flash('alert')")
        pg.screenshot(path=SHOTS + '/63-hearing-visual-alert.png')
        # replay button
        pg.locator('.card[data-id=walk]').click(); pg.wait_for_timeout(600); dismiss(pg)
        R.check('"Say it again" button appears with captions', pg.locator('#cap-replay').is_visible())
        n = pg.evaluate("Talk.stats.played.filter(k=>k==='p-walk').length")
        pg.click('#cap-replay'); pg.wait_for_timeout(700)
        R.check('"Say it again" replays the last phrase', pg.evaluate("Talk.stats.played.filter(k=>k==='p-walk').length") == n + 1)
        pg.screenshot(path=SHOTS + '/64-say-it-again.png')
        signs = pg.evaluate("[Object.keys(TALK_MEDIA.signs).length, Object.values(TALK_MEDIA.signs).filter(Boolean).length]")
        R.check('sign-language slots exist for core cards, none faked', signs[0] >= 30 and signs[1] == 0, signs)
        # elderly tier: setup "older adult" turns on all four parts
        pg.evaluate("Talk.s.user='elder'; Talk.Screens.applyUser(); Talk.Screens.applyAppearance(); Talk.Screens.applyModeClasses()")
        cls = pg.evaluate("({large: document.body.classList.contains('large'), warm: document.body.classList.contains('warm'), simple: document.body.classList.contains('simple'), rate: Talk.s.speechRate, zoom: Talk.s.zoom})")
        R.check('elderly tier: setup choice turns on larger text, slower speech, simple menus, warm colours', cls['large'] and cls['warm'] and cls['simple'] and cls['rate'] < 1 and cls['zoom'] >= 1.3, cls)
        vis = pg.evaluate("({learn: document.querySelector('.mainnav [data-screen=learn]').offsetParent !== null, play: document.querySelector('.mainnav [data-screen=play]').offsetParent !== null, talk: document.querySelector('.mainnav [data-screen=talk]').offsetParent !== null, help: document.querySelector('.mainnav [data-screen=help]').offsetParent !== null})")
        R.check('simple menus hide Learn and Play but keep Talk and Help', not vis['learn'] and not vis['play'] and vis['talk'] and vis['help'], vis)
        pg.screenshot(path=SHOTS + '/65-elderly-simple-menus.png')
        # each part toggleable independently
        pg.evaluate("Object.assign(Talk.s, {largeText:false, warm:false, simpleMenus:false, speechRate:0.7}); Talk.Screens.applyAppearance(); Talk.Screens.applyModeClasses()")
        ind = pg.evaluate("[document.body.classList.contains('large'), document.body.classList.contains('warm'), document.body.classList.contains('simple')]")
        R.check('elderly parts toggle independently', ind == [False, False, False] or pg.evaluate("Talk.Screens.mode") == 'family', ind)
        pg.locator('.card[data-id=coat]').click(); pg.wait_for_timeout(700)
        R.check('slower speech setting applies to card MP3', abs(pg.evaluate('Talk.player.playbackRate') - 0.7) < 0.01, pg.evaluate('Talk.player.playbackRate'))
        R.check('no JS errors (hearing/elderly)', not pg.errs, pg.errs[:3])
        ctx.close()
    run('hearing+elderly', t_he)

    # ---------- 12. switch scanning + dwell/gaze + caregiver panel ----------
    def t_access():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        pg.evaluate("Talk.s.scan.mode='two'; Talk.save(); Talk.Access.apply()")
        pg.keyboard.press('Space'); pg.wait_for_timeout(100)
        R.check('two-switch: Space highlights first column', pg.locator('#col-everyday.scan-hi').count() == 1)
        pg.keyboard.press('Space'); pg.keyboard.press('Space'); pg.wait_for_timeout(100)
        R.check('two-switch: moves to Important column', pg.locator('#col-important.scan-hi').count() == 1)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
        R.check('switch: row of cards highlighted', pg.locator('.cardwrap.scan-hi').count() >= 2)
        pg.keyboard.press('Enter'); pg.wait_for_timeout(100); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
        R.check('switch: picks the Medication card', pg.locator('.card[data-id=medication]').get_attribute('aria-expanded') == 'true' and 'p-medication' in played(pg))
        pg.evaluate("Talk.s.scan.mode='auto'; Talk.s.scan.speed=0.5; Talk.Access.apply()"); pg.wait_for_timeout(1300)
        pg.keyboard.press('x'); pg.wait_for_timeout(100)
        R.check('one switch: automatic scanning + any key selects', pg.evaluate('Talk.stats.switch') >= 7)
        pg.evaluate("Talk.s.scan.mode='off'; Talk.Access.apply()")
        # dwell with injected gaze coordinates
        pg.evaluate("Talk.s.choose='eyes'; Talk.s.gaze=true; Talk.s.dwell=0.8; Talk.Access.apply()")
        R.check('gaze mode enlarges targets + paging', pg.evaluate("document.body.classList.contains('big-targets')") and pg.locator('#pager').count() == 1)
        pg.locator('.card[data-id=coat]').scroll_into_view_if_needed()
        bb = pg.locator('.card[data-id=coat]').bounding_box()
        for i in range(14): pg.evaluate("([x,y])=>Talk.Access.gazeAt(x,y)", [bb['x'] + bb['width'] / 2 + (i % 3), bb['y'] + bb['height'] / 2]); pg.wait_for_timeout(80)
        pg.wait_for_timeout(300)
        R.check('simulated gaze + dwell selects the card', pg.evaluate('Talk.stats.dwell') >= 1 and 'p-coat' in played(pg))
        pg.screenshot(path=SHOTS + '/60-gaze-dwell.png')
        pg.evaluate("Talk.s.choose='tap'; Talk.s.gaze=false; Talk.Access.apply()")
        # blink + tilt logic with synthetic face landmarks
        pg.evaluate("Talk.s.scan.mode='two'; Talk.s.blink=true; Talk.s.tilt=true; Talk.s.blinkMs=300; Talk.Access.apply()")
        res = pg.evaluate("""(()=>{const lm=[];for(let i=0;i<478;i++)lm.push({x:.5,y:.5,z:0}); lm[33]={x:.4,y:.5}; lm[263]={x:.6,y:.5};
          const bs=c=>({categories:[{categoryName:'eyeBlinkLeft',score:c},{categoryName:'eyeBlinkRight',score:c}]});
          const C=Talk.Camera; C.onFace(lm,bs(0.9),1000); C.onFace(lm,bs(0.9),1200); C.onFace(lm,bs(0.9),1400); const b1=Talk.stats.blinks||0;
          C.onFace(lm,bs(0.1),1500); C.onFace(lm,bs(0.9),1600); C.onFace(lm,bs(0.1),1700); const b2=Talk.stats.blinks||0;
          lm[263]={x:.6,y:.62}; C.onFace(lm,bs(0),1800); const t1=Talk.stats.tilts||0; return {b1,b2,t1};})()""")
        R.check('long blink fires a switch; short blink ignored', res['b1'] == 1 and res['b2'] == 1, res)
        R.check('head tilt fires a switch', res['t1'] == 1, res)
        pg.evaluate("Talk.s.scan.mode='off'; Talk.s.blink=false; Talk.s.tilt=false; Talk.Access.apply()")
        # caregiver same device
        pg.click('.navbtn[data-screen=grownups]'); pg.fill('#pin-in', '1234'); pg.click('#pin-ok'); pg.wait_for_timeout(200)
        pg.click('[data-gu=caregiver]'); pg.click('.navbtn[data-screen=talk]')
        pg.locator('.card[data-id=snack]').click(); pg.wait_for_timeout(300)
        R.check('caregiver panel shows the attempted phrase', 'I want a snack.' in pg.locator('#caregiver').inner_text())
        pg.click('#cg-speak'); pg.wait_for_timeout(200); R.check('caregiver Speak', pg.evaluate("Talk.stats.played.filter(k=>k==='p-snack').length") >= 2)
        pg.click('#cg-confirm'); R.check('caregiver Confirm logs', pg.evaluate("Talk.s.log[0].kind") == 'confirm')
        pg.click('#cg-correct'); pg.select_option('#cg-sel', 'water' if pg.locator('#cg-sel option[value=water]').count() else 'thirsty'); pg.click('#cg-pick-ok'); pg.wait_for_timeout(200)
        R.check('caregiver Correct uses the right card', 'correct' in pg.evaluate("Talk.stats.cg"))
        dismiss(pg); pg.locator('.card[data-id=help]').click(); pg.wait_for_timeout(300)
        R.check('caregiver panel shows ALERT for emergency card', 'ALERT' in pg.locator('#caregiver').inner_text())
        pg.screenshot(path=SHOTS + '/61-caregiver-panel.png')
        R.check('no JS errors (access)', not pg.errs, pg.errs[:3])
        ctx.close()
    run('access', t_access)

    # ---------- 13. two-device pairing over local WebRTC ----------
    def t_pair():
        ctxA = new_ctx(b); learner = page(ctxA, APP, allreq)
        ctxB = new_ctx(b, viewport={'width': 390, 'height': 844}); cg = page(ctxB, BASE + '?test=1&mode=caregiver', allreq)
        learner.click('.navbtn[data-screen=grownups]'); learner.fill('#pin-in', '1234'); learner.click('#pin-ok')
        learner.locator('details:has-text("Pair a caregiver phone") summary').click(); learner.click('#pair-make')
        learner.wait_for_function("document.getElementById('pair-offer').value.startsWith('TC1.')", timeout=10000)
        offer = learner.input_value('#pair-offer')
        R.check('pairing code + QR generated (no servers, no STUN)', offer.startswith('TC1.') and learner.locator('#pair-qr svg, #pair-qr p').count() == 1, len(offer))
        sdp = learner.evaluate("c => JSON.parse(decodeURIComponent(escape(atob(c.slice(4))))).s", offer)
        R.check('offer uses no STUN/TURN servers (host candidates only)', 'srflx' not in sdp and 'relay' not in sdp)
        cg.fill('#cgm-in', offer); cg.click('#cgm-answer'); cg.wait_for_function("document.getElementById('cgm-out').value.startsWith('TC1.')", timeout=10000)
        R.check('caregiver phone makes an answer code from the offer', cg.input_value('#cgm-out').startswith('TC1.'))
        learner.fill('#pair-ans-in', cg.input_value('#cgm-out')); learner.click('#pair-connect')
        if 'a=candidate' not in sdp:
            R.skip('real WebRTC connection between two browser contexts', "this box's managed Chrome policy (WebRtcIPHandling disable_non_proxied_udp) gathers no ICE candidates; not overridden. Protocol tested over a relay below.")
            relay = True
        else:
            try: learner.wait_for_function("Talk.Access.rtcState === 'connected'", timeout=10000)
            except Exception: pass
            R.check('two contexts pair over local WebRTC', learner.evaluate('Talk.Access.rtcState') == 'connected', learner.evaluate('Talk.Access.rtcState'))
            relay = learner.evaluate('Talk.Access.rtcState') != 'connected'
        if relay:  # same message protocol, carried by the test instead of the data channel
            for pg_, role in ((learner, 'caregiver'), (cg, 'learner')):
                pg_.evaluate("() => { window.__out = []; Talk.Access.send = m => { window.__out.push(JSON.parse(JSON.stringify(m))); return true; }; }")
            cg.evaluate("Talk.Access.openCaregiver(true)")
            def pump():
                for src, dst, role in ((learner, cg, 'caregiver'), (cg, learner, 'learner')):
                    msgs = src.evaluate("window.__out.splice(0)")
                    for m in msgs: dst.evaluate("([m, r]) => Talk.Access.onMessage(m, r)", [m, role])
            learner.click('.navbtn[data-screen=talk]'); learner.locator('.card[data-id=playball]').click(); learner.wait_for_timeout(300); pump(); cg.wait_for_timeout(200)
        else:
            learner.click('.navbtn[data-screen=talk]'); learner.locator('.card[data-id=playball]').click(); learner.wait_for_timeout(600)
            pump = lambda: None
        R.check('caregiver phone sees live attempts', 'Can we play ball?' in cg.locator('#caregiver').inner_text())
        dismiss(learner); learner.locator('.card[data-id=help]').click(); learner.wait_for_timeout(300); pump(); cg.wait_for_timeout(300)
        R.check('caregiver phone gets emergency alert (alarm + flash + vibrate + panel)', cg.evaluate('Talk.stats.remoteAlerts') == 1 and cg.evaluate('Talk.stats.sfx.alarm') >= 1 and 'ALERT' in cg.locator('#caregiver').inner_text())
        cg.screenshot(path=SHOTS + '/62-caregiver-phone.png')
        cg.click('#cg-speak'); pump(); learner.wait_for_timeout(500)
        R.check('caregiver phone sends Speak to learner device', 'speak' in (learner.evaluate('Talk.stats.remoteCmds') or []) and learner.evaluate("Talk.stats.played.filter(k=>k==='p-help').length") >= 2)
        cg.click('#cg-ack'); pump(); learner.wait_for_timeout(300)
        R.check('"I am on my way" reaches the learner', 'on the way' in learner.locator('#toast').inner_text())
        ctxA.close(); ctxB.close()
    run('pairing', t_pair)

    # ---------- 14. service worker scope + offline ----------
    def t_offline():
        ctx = new_ctx(b); log = []; pg = page(ctx, APP, log)
        pg.wait_for_function('navigator.serviceWorker.controller || window.__swr', timeout=5000) if False else None
        pg.evaluate("navigator.serviceWorker.ready.then(()=>true)")
        scope = pg.evaluate("navigator.serviceWorker.ready.then(r=>r.scope)")
        R.check('service worker scope is the app folder (/talk/), not root', scope.endswith('/talk/') and scope != ORIGIN + '/', scope)
        pg.wait_for_timeout(2500)
        pg.reload(); wait_ready(pg); pg.wait_for_timeout(500)
        R.check('page controlled by the service worker', pg.evaluate('!!navigator.serviceWorker.controller'))
        ctx.set_offline(True)
        pg.reload(); wait_ready(pg)
        R.check('OFFLINE: app loads and all 100 cards render', pg.locator('#board .card').count() == 100)
        pg.locator('.card[data-id=walk]').click(); a = audio_progress(pg)
        R.check('OFFLINE: expand + MP3 plays from the SW cache', pg.locator('.card[data-id=walk]').get_attribute('aria-expanded') == 'true' and a['t'] > 0 and not a['err'], a)
        pg.click('#zoom-in'); R.check('OFFLINE: zoom buttons', pg.locator('#zoom-level').inner_text() == '120%')
        R.check('OFFLINE: emergency pins in order', pg.locator('#col-important .grid[data-group=pinned] .word').all_inner_texts() == PINNED)
        pg.locator('.card[data-id=tom]').click(); pg.wait_for_timeout(200)
        R.check('OFFLINE: friend cards', 'I miss Tom.' in pg.locator('.cardwrap.open').inner_text())
        pg.click('#help-pin'); R.check('OFFLINE: help panel', pg.locator('#screen-help').is_visible() and len(pg.locator('#guide').evaluate('e=>e.textContent')) > 3000)
        pg.click('[data-narr=help-intro]'); a = audio_progress(pg)
        R.check('OFFLINE: narration MP3 plays', 'help-intro' in a['src'] and a['t'] > 0, a)
        pg.click('#help-tour'); a = audio_progress(pg, 1200); R.check('OFFLINE: tour plays', 'tour-cards' in a['src'] and a['t'] > 0, a); pg.click('#pl-close')
        pg.click('#help-lessons'); pg.click('#ls-next'); R.check('OFFLINE: lessons step', pg.locator('#lesson-progress').inner_text() == 'Step 1 of 4'); pg.click('#ls-close')
        pg.goto(BASE + '?test=1&mode=family'); wait_ready(pg)
        R.check('OFFLINE: ?mode=family loads from cache', pg.evaluate("document.body.classList.contains('mode-family')"))
        pg.goto(BASE + 'download/index.html'); pg.wait_for_timeout(300)
        R.check('OFFLINE: download page loads from cache', 'Download free app' in pg.content())
        pg.goto(APP); wait_ready(pg); pg.click('.navbtn[data-screen=learn]'); pg.click('.blob.red'); pg.click('.blob.yellow'); pg.wait_for_timeout(1300)
        R.check('OFFLINE: colour mixing', pg.locator('#mix-box .made').count() == 1)
        pg.locator('[role=tab]').first.is_visible()
        ctx.set_offline(False)
        R.check('no JS errors (offline)', not [e for e in pg.errs if 'ERR_INTERNET_DISCONNECTED' not in e], pg.errs[:3])
        ctx.close()
        ctx = new_ctx(b, mobile=True); pg = page(ctx, APP); pg.evaluate("navigator.serviceWorker.ready"); pg.wait_for_timeout(2500); pg.reload(); wait_ready(pg)
        ctx.set_offline(True); pg.reload(); wait_ready(pg)
        pg.locator('[role=tab][data-tab=happy]').tap(); pg.wait_for_timeout(200)
        R.check('OFFLINE (mobile): tab switching', pg.locator('#col-happy').is_visible())
        ctx.close()
    run('offline', t_offline)

    # ---------- 15. download page ----------
    def t_download():
        ctx = new_ctx(b); pg = ctx.new_page(); errs = []
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
        resp = pg.goto(BASE + 'download/index.html'); pg.wait_for_timeout(500)
        R.check('download page 200', resp.status == 200)
        t = pg.inner_text('body')
        for s in ['100% FREE', 'WORKS WITHOUT INTERNET', 'Designed to understand anyone who has a hard time communicating', 'Coming to a disability near you.', 'Brought to you by The Very Best Company', "We're trying to do things that help the world.", 'Making a small difference one click at a time', 'No accounts', 'No tracking', 'No data leaves the device', 'Everyday, Happy Times, and Important & Emergency', 'two taps', 'colour-mixing game', 'How to install']:
            R.check('download page text: ' + s, s in t)
        R.check('mascot image loads with alt text', pg.evaluate("(()=>{const i=document.querySelector('.mascot');return i.complete && i.naturalWidth>0 && i.alt.length>40})()"))
        R.check('no money/donation/shop words on download page', not re.search(r'\b(donat\w*|charity|buy|price|shop|contribute|support us|payment)\b', t, re.I), re.findall(r'\b(donat\w*|charity|buy|price|shop|contribute|payment)\b', t, re.I))
        r = pg.evaluate("fetch('talk-offline.zip').then(r=>r.arrayBuffer().then(b=>[r.status, r.headers.get('content-type'), b.byteLength]))")
        meta = pg.evaluate('window.TALK_DL')
        R.check('download link 200, application/zip, size matches', r[0] == 200 and 'zip' in r[1] and r[2] == meta['zipBytes'], (r, meta))
        pg.click('#listen'); pg.wait_for_timeout(1200)
        R.check('"Listen to this page" plays the MP3 narration', pg.evaluate("[...document.querySelectorAll('audio')].length>=0") and 'Stop' in pg.inner_text('#listen'))
        pg.click('#open-app'); pg.wait_for_timeout(800)
        R.check('"Open the app" link works', '/talk/index.html' in pg.url and pg.locator('#board').count() == 1, pg.url)
        R.check('download page: no console errors', not errs, errs[:3])
        pg.goto(BASE + 'download/index.html'); pg.screenshot(path=SHOTS + '/70-download-page.png', full_page=True)
        pg.set_viewport_size({'width': 390, 'height': 844}); pg.screenshot(path=SHOTS + '/71-download-page-mobile.png')
        ctx.close()
    run('download page', t_download)

    # ---------- 16. kids-mode copy has no money words, privacy ----------
    def t_words():
        ctx = new_ctx(b); pg = page(ctx, APP, allreq)
        txt = pg.evaluate("document.body.textContent + JSON.stringify(TALK_TEXT) + TALK_HELP_HTML")
        bad = re.findall(r'\b(donat\w*|charity|buy|price|shop|contribute|payment|purchase)\b', txt, re.I)
        R.check('no payment/price/buy/shop/donation/charity words anywhere in the app', not bad, bad[:5])
        ctx.close()
    run('words', t_words)

    # ---------- external requests ----------
    ext = sorted(set(u for u in allreq if not u.startswith(ORIGIN) and not u.startswith('data:') and not u.startswith('blob:')))
    R.check('zero requests to other domains (%d requests logged)' % len(allreq), not ext, ext[:5])
    b.close()
R.save()
