import json
from faster_whisper import WhisperModel
m = WhisperModel('small.en', device='cpu', compute_type='int8')
out = {}
for k in ['welcome', 'welcome-video', 'help-intro', 'download-page']:
    import subprocess, numpy as np
    raw = subprocess.check_output(['ffmpeg','-v','error','-i','talk/audio/%s.mp3' % k,'-f','f32le','-ac','1','-ar','16000','-'])
    segs, _ = m.transcribe(np.frombuffer(raw, dtype=np.float32), beam_size=5)
    out[k] = ' '.join(s.text.strip() for s in segs)
    print(k, '::', out[k], flush=True)
json.dump(out, open('tests/whisper-brand.json', 'w'), indent=1)
