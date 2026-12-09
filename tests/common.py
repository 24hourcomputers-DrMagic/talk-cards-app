import json, os, time
CHROME = '/usr/bin/google-chrome'
SHOTS = os.path.join(os.path.dirname(__file__), '..', 'screenshots-review')
os.makedirs(SHOTS, exist_ok=True)
SKIP_WELCOME = """(() => { try { if (!localStorage.getItem('talkcards.v1')) localStorage.setItem('talkcards.v1', JSON.stringify({welcomeSeen:true, firstRunDone:true})); } catch(e){} })();"""
class Results:
    def __init__(self, suite): self.suite = suite; self.rows = []
    def check(self, name, ok, detail=''):
        self.rows.append({'test': name, 'pass': bool(ok), 'detail': str(detail)[:300]})
        print(('PASS ' if ok else 'FAIL ') + name + ('  — ' + str(detail)[:200] if detail != '' else ''), flush=True)
        return ok
    def skip(self, name, detail=''):
        self.rows.append({'test': name, 'pass': None, 'detail': str(detail)[:300]}); print('SKIP ' + name + '  — ' + str(detail)[:200], flush=True)
    def run(self, name, fn):
        try: fn()
        except Exception as e: self.check(name + ' (exception)', False, repr(e)[:300])
    def save(self):
        p = os.path.join(os.path.dirname(__file__), 'results-%s.json' % self.suite)
        json.dump(self.rows, open(p, 'w'), indent=1)
        n = sum(1 for r in self.rows if r['pass']); k = sum(1 for r in self.rows if r['pass'] is None); t = len(self.rows) - k
        print('\n%s: %d/%d passed, %d skipped' % (self.suite, n, t, k))
        return n, t
def wait_ready(pg):
    pg.wait_for_function('window.Talk && Talk.ready === true', timeout=20000)
