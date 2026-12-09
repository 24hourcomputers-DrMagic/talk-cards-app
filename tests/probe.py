from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome')
    pg = b.new_page(); pg.on('console', lambda m: print('console', m.text[:200]) if m.type=='error' else None)
    pg.goto('http://127.0.0.1:8793/tests/probe.html')
    print(json.dumps(pg.evaluate("run(['/tests/fixtures/pose1.png','/tests/fixtures/pose2.png','/tests/fixtures/pose3.png'])"), indent=0)[:1500])
    b.close()
