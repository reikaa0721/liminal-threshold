# Regenerate compact RMS envelopes when a score changes.
from subprocess import check_output
import json, numpy as np
from pathlib import Path
peaks=[]
for i in range(1,5):
    raw=check_output(['ffmpeg','-loglevel','error','-i',f'public/music/{i}.mp3','-ar','8000','-ac','1','-f','f32le','-'])
    samples=np.frombuffer(raw,dtype='<f4')
    envelope=np.array([np.mean(x*x)**.5 for x in np.array_split(samples,256)])
    peaks.append((envelope/envelope.max()*100).astype(int).tolist())
Path('src/peaks.json').write_text(json.dumps(peaks))
