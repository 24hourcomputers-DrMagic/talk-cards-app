"""Build step: write sw.js with the precache list + version, the offline ZIP, and download-meta.js.
The served folder is talk/ (copy it to the site as /talk/)."""
import hashlib, json, os, zipfile
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'talk'))
EXCLUDE_DIRS = {'camera'}
def core_files():
    out = []
    for d, dirs, files in os.walk(ROOT):
        rel = os.path.relpath(d, ROOT)
        if rel.split(os.sep)[0] in EXCLUDE_DIRS: continue
        for f in files:
            p = os.path.normpath(os.path.join(rel, f)).replace(os.sep, '/')
            if p in ('sw.js', 'download/download-meta.js') or p.endswith('.zip') or p.endswith('.mp4') or f.startswith('.'): continue
            out.append(p)
    return sorted(out)
files = core_files()
h = hashlib.sha256()
for f in files: h.update(f.encode()); h.update(open(os.path.join(ROOT, f), 'rb').read())
ver = h.hexdigest()[:12]
sw = open(os.path.join(os.path.dirname(__file__), 'sw-template.js')).read()
sw = sw.replace('__VERSION__', ver).replace('__PRECACHE__', json.dumps(['./'] + files + ['download/download-meta.js'], indent=0))
open(os.path.join(ROOT, 'sw.js'), 'w').write(sw)
# offline ZIP (opens from index.html with no server). Camera pack is left out (needs a web address).
zpath = os.path.join(ROOT, 'download', 'talk-offline.zip')
if os.path.exists(zpath): os.remove(zpath)
with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in files + ['sw.js']:
        z.write(os.path.join(ROOT, f), 'talk-cards/' + f)
    z.writestr('talk-cards/README.txt', 'Talk Cards (free, offline)\n\nOpen index.html in your browser. No internet is needed.\nNothing you do leaves your device.\nCamera features (movement, eye gaze, blinks) need the app opened from its web address or installed.\n\nBrought to you by The Very Best Company. We\'re trying to do things that help the world.\nMaking a small difference one click at a time.\nhttps://theverybestcompany.com\n')
zsize = os.path.getsize(zpath)
open(os.path.join(ROOT, 'download', 'download-meta.js'), 'w').write('window.TALK_DL = %s;\n' % json.dumps({'zipBytes': zsize, 'zipMB': round(zsize / 1e6, 1), 'version': ver}))
# download-meta.js is deliberately NOT inside the ZIP (it records the ZIP's own size); the page works without it.
def du(p):
    t = 0
    for d, _, fs in os.walk(p):
        for f in fs: t += os.path.getsize(os.path.join(d, f))
    return t
print(json.dumps({'version': ver, 'precache_files': len(files) + 2, 'core_bytes': sum(os.path.getsize(os.path.join(ROOT, f)) for f in files), 'zip_bytes': os.path.getsize(zpath), 'camera_bytes': du(os.path.join(ROOT, 'camera')), 'folder_bytes': du(ROOT)}, indent=1))
