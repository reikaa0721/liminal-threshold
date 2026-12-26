"""Offline audio smoke tests. Decode via ffmpeg, including Xing gapless metadata."""
from pathlib import Path
import re
import subprocess
import numpy as np

music = Path(__file__).resolve().parents[1] / 'public' / 'music'
for i, length in enumerate([120, 115.2, 102.4, 128],1):
    p = subprocess.run(['ffmpeg','-hide_banner','-nostdin','-i',str(music/f'{i}.mp3'),
                        '-af','ebur128=peak=true','-f','f32le','-'],
                        check=True, capture_output=True)
    log = p.stderr.decode()
    loudness = float(re.findall(r'I:\s+(-?[\d.]+) LUFS',log)[-1])
    peak = float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',log)[-1])
    pcm = np.frombuffer(p.stdout, dtype='f').reshape(-1, 2)
    seam = abs(pcm[0]-pcm[-1]).max()
    lr = np.corrcoef(pcm.T)[0,1]
    level = 10*np.log10(np.mean(pcm.reshape(-1,1600*2)**2,axis=1))
    print(f'{i} | {len(pcm)/32000:g} s | {loudness} LUFS | {peak} dBTP | L/R r={lr:.3f} | seam={seam:.4f} FS | lowest RMS={level.min():.1f} dBFS')
    assert len(pcm)==int(32000*length)
    assert -20 < loudness < -16 and peak < 0
    assert seam < .04 and level.min()>-60 and np.all(np.isfinite(pcm))
    assert .3 < lr < .9999
