import sys, json
from playwright.sync_api import sync_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8793/talk/?test=1'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--autoplay-policy=no-user-gesture-required'])
    pg = b.new_page(viewport={'width': 1366, 'height': 900})
    errs = []
    pg.on('console', lambda m: errs.append(m.type + ': ' + m.text) if m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: errs.append('PAGEERROR: ' + str(e)))
    pg.goto(URL); pg.wait_for_timeout(1500)
    print('cards', pg.locator('#board .card').count())
    print('welcome visible', pg.locator('#welcome').is_visible())
    pg.click('#welcome-start'); pg.wait_for_timeout(1500)
    print('player visible', pg.locator('#player').is_visible(), pg.locator('#player-cap').inner_text())
    pg.click('#pl-close'); pg.wait_for_timeout(500)
    print('setup visible', pg.locator('#setup').is_visible())
    for i in range(4): pg.locator('#setup-body button[data-v]').first.click(); pg.wait_for_timeout(200)
    pg.locator('.card[data-id="playball"]').click(); pg.wait_for_timeout(700)
    print('expanded', pg.locator('.cardwrap.open').count(), pg.locator('.cardwrap.open .phrase').inner_text())
    pg.screenshot(path='/tmp/smoke.png')
    for s in ['learn', 'play', 'help']:
        pg.click(f'.navbtn[data-screen={s}]'); pg.wait_for_timeout(500)
    print('\n'.join(errs[:30]))
    b.close()
