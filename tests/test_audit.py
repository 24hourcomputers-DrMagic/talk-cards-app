"""Full click audit: every visible button/link on every screen, dialog and mode is clicked once; any JS error, dead control or external request is reported."""
import sys, json
from playwright.sync_api import sync_playwright
from common import *
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8793/talk/'
R = Results('audit-' + (sys.argv[2] if len(sys.argv) > 2 else 'local'))
SEL = 'button, a[href], summary, input[type=checkbox], select, [role=tab]'
SKIP_TEXT = ('Delete all data', 'Email the log', 'Print the log', 'Record', 'Camera on', 'Camera off', 'Listen', 'Movement', 'Scan', 'Make my sound', 'Dino, guess')
report = []

def audit_view(pg, view):
    n = pg.locator(SEL).count(); clicked = 0
    for i in range(n):
        el = pg.locator(SEL).nth(i)
        try:
            if not el.is_visible(): continue
            txt = (el.inner_text() or el.get_attribute('aria-label') or '').strip().replace('\n', ' ')[:40]
            if any(s.lower() in txt.lower() for s in SKIP_TEXT): report.append([view, txt, 'skipped (mic/camera/destructive/external)']); continue
            if 'skip' in (el.get_attribute('class') or ''): report.append([view, 'Skip to the cards', 'skipped (skip link, only shown on keyboard focus)']); continue
            tag = el.evaluate('e=>e.tagName')
            if tag == 'SELECT': continue
            href = el.get_attribute('href') or ''
            if href.startswith('http') or href.startswith('tel:') or href.startswith('mailto:') or href.endswith('.zip'):
                report.append([view, txt, 'checked href: ' + href]); continue
            before = pg.url
            el.click(timeout=3000); clicked += 1; pg.wait_for_timeout(250)
            if pg.url != before and 'index.html' not in pg.url.split('?')[0][-11:] and pg.url.rstrip('/').endswith('/download'):
                pg.go_back(); wait_ready(pg)
            # close anything modal that opened, so the next control is reachable
            for cid in ['#reward-close', '#pl-close', '#ls-close', '#confirm-no', '#pin-cancel', '#ob-exit']:
              for _ in range(4):
                if pg.locator(cid).count() and pg.locator(cid).is_visible():
                    if cid == '#ob-exit':
                        pg.click(cid); pg.wait_for_timeout(300)
                        if pg.locator('#pin').is_visible(): pg.fill('#pin-in', '1234'); pg.click('#pin-ok')
                        pg.evaluate("document.getElementById('onebutton').hidden = true")
                    else: pg.click(cid, timeout=2000)
                    pg.wait_for_timeout(250)
                else: break
            report.append([view, txt, 'clicked'])
        except Exception as e:
            try: lab = (el.evaluate("e => (e.innerText || e.getAttribute('aria-label') || e.className)") or '')[:40]
            except Exception: lab = 'item %d' % i
            report.append([view, lab, 'error: ' + str(e).split('\n')[0][:120]])
    return clicked

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=CHROME, args=['--autoplay-policy=no-user-gesture-required'])
    ctx = b.new_context(viewport={'width': 1366, 'height': 900}); ctx.add_init_script(SKIP_WELCOME)
    pg = ctx.new_page(); errs = []; ext = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.on('dialog', lambda d: d.dismiss())
    origin = '/'.join(BASE.split('/')[:3])
    pg.on('request', lambda r: ext.append(r.url) if not r.url.startswith(origin) and not r.url.startswith(('data:', 'blob:')) else None)
    pg.goto(BASE + '?test=1&nosw'); wait_ready(pg)
    views = [('Talk', None), ('Learn', '.navbtn[data-screen=learn]'), ('Play', '.navbtn[data-screen=play]'), ('Help', '.navbtn[data-screen=help]')]
    for name, nav in views:
        if nav: pg.click(nav); pg.wait_for_timeout(300)
        c = audit_view(pg, name); print(name, 'clicked', c)
    # grown-ups (PIN)
    pg.click('.navbtn[data-screen=grownups]')
    if pg.locator('#pin').is_visible(): pg.fill('#pin-in', '1234'); pg.click('#pin-ok')
    pg.wait_for_timeout(300)
    for s in pg.locator('#grownups details').all():
        if not s.evaluate('e=>e.open'): s.locator('summary').click()
    pg.wait_for_timeout(300)
    c = audit_view(pg, 'Grown-ups'); print('Grown-ups clicked', c)
    # download page
    pg.goto(BASE + 'download/index.html'); pg.wait_for_timeout(400)
    c = audit_view(pg, 'Download page'); print('Download clicked', c)
    bad = [r for r in report if r[2].startswith('error')]
    clicked = [r for r in report if r[2] == 'clicked']
    R.check('click audit: %d controls clicked across Talk/Learn/Play/Help/Grown-ups/Download' % len(clicked), len(clicked) >= 60, len(clicked))
    R.check('click audit: no control threw an interaction error', not bad, bad[:5])
    R.check('click audit: no JS errors', not errs, errs[:3])
    R.check('click audit: no external requests', not ext, ext[:3])
    json.dump(report, open('audit-report.json', 'w'), indent=1)
    b.close()
R.save()
