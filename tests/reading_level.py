"""Reading-level check (Flesch-Kincaid grade) for the app's spoken/written text. Kids target grade 2-3, adults grade 5-6."""
import re, json, subprocess
def syl(w):
    w = w.lower(); w = re.sub(r'[^a-z]', '', w)
    if not w: return 0
    n = len(re.findall(r'[aeiouy]+', w))
    if w.endswith('e') and not w.endswith(('le', 'ee')) and n > 1: n -= 1
    return max(1, n)
def fk(text):
    sents = [s for s in re.split(r'[.!?]+', text) if s.strip()]
    words = re.findall(r"[A-Za-z']+", text)
    if not sents or not words: return None
    return round(0.39 * len(words) / len(sents) + 11.8 * sum(syl(w) for w in words) / len(words) - 15.59, 1)
js = subprocess.check_output(['node', '-e', "global.window={};require('./talk/audio-index.js');require('./talk/data.js');const T=window.TALK_TEXT;const phrases=[];const walk=o=>{if(!o||typeof o!=='object')return;if(o.phrase)phrases.push(o.phrase);for(const k in o)walk(o[k])};walk(window.TALK_DATA);console.log(JSON.stringify({narr:T.narr,lessons:T.lessons,tour:T.tour,phrases}))"]).decode()
d = json.loads(js)
narr_all = ' '.join(v if isinstance(v, str) else json.dumps(v) for v in d['narr'].values())
def flat(o, acc):
    if isinstance(o, str): acc.append(o)
    elif isinstance(o, dict): [flat(v, acc) for v in o.values()]
    elif isinstance(o, list): [flat(v, acc) for v in o]
    return acc
less = ' '.join(flat(d['lessons'], [])); tour = ' '.join(flat(d['tour'], [])); phr = ' '.join(d['phrases'])
res = {'card phrases (100)': fk(phr), 'lessons': fk(less), 'tour': fk(tour), 'narration (all)': fk(narr_all)}
for k, v in res.items(): print('%-22s grade %s' % (k, v))
json.dump(res, open('tests/reading-level.json', 'w'), indent=1)
