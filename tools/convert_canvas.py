"""Convert the 'First Words: Phrase Cards' canvas (JSX) into plain-JS data: cards + SVG drawings."""
import re, json
src = open('canvas-source.txt').read().split('\n')
cards_src = src[28:146]
cart_src = '\n'.join(src[146:256])
K = 'stroke="#111111" stroke-width="3" stroke-linejoin="round" stroke-linecap="round" fill="none"'

def face(cx, cy, sad=False):
    m = (f'M{cx-7} {cy+9} Q{cx} {cy+3} {cx+7} {cy+9}' if sad else f'M{cx-7} {cy+5} Q{cx} {cy+12} {cx+7} {cy+5}')
    return f'<g {K}><circle cx="{cx-7}" cy="{cy-3}" r="2" fill="#111"/><circle cx="{cx+7}" cy="{cy-3}" r="2" fill="#111"/><path d="{m}"/></g>'

def jsx2svg(s):
    s = s.replace('{...k}', K)
    s = re.sub(r'\{face\(([^)]*)\)\}', lambda m: face(*[ (x.strip()=='true') if x.strip() in ('true','false') else float(x) if '.' in x else int(x) for x in m.group(1).split(',')]), s)
    s = re.sub(r'=\{`([^`]*)`\}', r'="\1"', s)
    s = re.sub(r'=\{(-?[0-9.]+)\}', r'="\1"', s)
    s = re.sub(r'=\{"([^"]*)"\}', r'="\1"', s)
    s = re.sub(r' ([a-z]+)([A-Z])([a-z]+)=', lambda m: ' %s-%s%s=' % (m.group(1), m.group(2).lower(), m.group(3)), s)
    s = re.sub(r'\s*/>', '/>', s)
    assert '{' not in s, s
    return s.strip()

art = {}
for m in re.finditer(r'case "([^"]+)": body = \((.*?)\); break;', cart_src):
    art[m.group(1)] = jsx2svg(m.group(2))
d = re.search(r'default: body = \((.*?)\);', cart_src)
art['_default'] = jsx2svg(d.group(1))

T911 = "This button should use the device's built-in emergency calling, and it needs a two-tap confirmation so it is not pressed by accident."
cards = []
for line in cards_src:
    line = line.strip()
    if not line.startswith('c("'): continue
    line = line.replace('T911', json.dumps(T911))
    body = line[2:line.rfind(')')]
    opts = {}
    om = re.search(r',\s*(\{ (pinned|placeholder|extra).*\})$', body)
    if om:
        o = om.group(1)
        body = body[:om.start()]
        if 'pinned: true' in o: opts['pinned'] = True
        if 'placeholder: true' in o: opts['placeholder'] = True
        em = re.search(r'extra: (\[.*?\])', o)
        if em: opts['extra'] = json.loads(em.group(1))
    parts = json.loads('[' + body + ']')
    g, icon, label, phrase, sound, note = parts
    c = dict(group=g, icon=icon, label=label, phrase=phrase, sound=sound, note=note, **opts)
    cards.append(c)
print(len(cards), 'cards;', len(art), 'drawings')
missing = sorted({c['icon'] for c in cards} - set(art))
print('missing art:', missing)
json.dump({'cards': cards, 'art': art}, open('canvas-cards.json', 'w'), indent=1)
