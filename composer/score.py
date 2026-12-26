"""Nami FM — four short scores for an imaginary studio ensemble.
No external recordings or sound banks. Render from this file with Python + ffmpeg.
"""
from functools import lru_cache
from pathlib import Path
from subprocess import run
import sys
import re
import numpy as np
from scipy import signal

SR = 32000
TAU = 2*np.pi
DEST = Path(__file__).resolve().parents[1] / 'public' / 'music'
DEST.mkdir(parents=True, exist_ok=True)


def time(n):
    return np.arange(round(n*SR), dtype=np.float32)/SR


def filt(x, f, kind='lowpass', order=2):
    return signal.sosfilt(signal.butter(order, f, kind, fs=SR, output='sos'), x).astype('f')


def noise(t, rng):
    return rng.standard_normal(len(t), dtype='f')


@lru_cache(None)
def sample(inst, m):
    # Stable variations for every key without storing any recorded samples.
    rng = np.random.default_rng(m + sum(map(ord, inst))*256)
    t = time({'hat':.20, 'ride':1.4, 'brush':.41, 'rim':.16,
              'sn':.27, 'kick':.46, 'pad':10, 'bass':2.9}.get(inst, 5.5))
    w = noise(t, rng)
    f = 440 * 2**((m-69)/12)
    e, s = np.exp, np.sin
    # A trace of flutter shared between the partials.
    a = TAU*f*(t + .000035*s(TAU*3.41*t+rng.random()) + .00029*s(3.7*t))
    if inst == 'kick':
        x = s(TAU*(51*t - .88*e(-t*39) - .14*e(-t*240))) * e(-12*t)
        x += .33*filt(w, 2400)*e(-t*216)
        x = np.tanh(x*1.48)*.9
    elif inst == 'sn':
        x = (.6*s(1180*t-.8*e(-75*t))+.22*s(2090*t))*e(-34*t)
        x += 1.48*filt(w,[800,8200],'bandpass')*e(-28*t)
        x = np.tanh(x)*.63
    elif inst == 'rim':
        x = (.9*s(2740*t)+.45*s(3610*t)+.62*s(8200*t)+.5*s(18100*t))*e(-72*t)
        x = .54*np.tanh(x+w*e(-124*t))
    elif inst in ('brush','hat','ride'):
        mid = filt(w, [2900,10000], 'bandpass')
        high = filt(w, [7100,12300], 'bandpass')
        if inst == 'brush':
            x = (.44*mid+.45*high+.5*filt(w,[500,3000],'bandpass'))*(t*35)*e(-25*t)
        elif inst == 'hat':
            x = (high+.19*mid+.11*s(38037*t))*e(-47*t)
        else:
            x = .45*(high+.5*mid+.1*s(13037*t)+.1*s(32183*t))*e(-4.1*t)
    elif inst == 'bass':
        # Finger bass, a slight pitch scoop, short fret noise.
        a -= .22*e(-t*38)
        x = .86*s(a+.085*s(2*a)) + (.41*s(2*a)+.23*s(3*a)+.125*s(4*a))*e(-3*t)
        x = np.tanh(x*1.33)*e(-t*.93) + .24*e(-60*t)*filt(w,1700)
        x *= (1-e(-t*260))*.92
    elif inst == 'keys':
        # Tines: a soft FM attack followed by a beating sinusoidal pair.
        x = s(a + (.22+.48*e(-7*t))*s(2*a) + .20*e(-13*t)*s(4.99*a))
        x += .23*s(2*a-.21)*e(-2.3*t)+.3*s(1.0015*a)
        x *= .51*e(-1.15*t)*(1-e(-341*t))*(.91+.09*s(t*29))
        x += .125*filt(w,2600)*e(-t*93)
    elif inst in ('guitar','piano'):
        guitar = inst == 'guitar'
        x = np.zeros_like(t)
        # Dispersive strings. Different plucking position and body modes per instrument.
        for k in range(1,min(15, int(12500/f))):
            kf = k*f
            partial = a*k*(1 + .000035*k*k)
            v = np.sin((.62 if guitar else .38)*k) / (k**1.25)
            v *= 1+.38*np.exp(-((kf-270)/150)**2)
            ring = np.exp(-t*((1.85 if guitar else .76)+.00053*f+.51*(k-1)))
            tone = s(partial)
            if not guitar:
                tone += .55*s(partial*1.00125)+.47*s(partial*.99847)
            x += v*ring*tone
        x *= (1-e(-385*t))*(.62 if guitar else .45)
        x += (.21 if guitar else .17)*filt(w, 3400 if guitar else 970)*e(-98*t)
    elif inst == 'pad':
        x = np.zeros_like(t)
        for detune in [-.007,-.003,0,.002,.006]:
            phase = a*(1+detune) + rng.uniform(-np.pi,np.pi)
            x += s(phase)+.38*s(phase*2)+.12*s(phase*3)+.07*s(phase*4)
        x *= .143*(1-e(-2.4*t))*(1-.3*e(-.55*t))*e(-.055*t)
    elif inst in ('flute','horn'):
        horn = inst == 'horn'
        a += (.31 if horn else .18)*s(31*t)*(1-e(-5*t)) + 1.45*e(-35*t)
        x = s(a)+(.52 if horn else .22)*s(2*a)+(.28 if horn else .11)*s(3*a)
        x += .09*s(4*a) + (.16 if horn else .28)*filt(w,[800,3500],'bandpass')
        x *= .49*(1-e(-32*t))*(.89+.11*s(t*23))*e(-.49*t)
    elif inst == 'vibes':
        x = s(a)+.09*s(4*a)*e(-t*2.9)+.055*s(9.98*a)*e(-t*9)
        x *= .58*(1-e(-330*t))*e(-1.2*t)*(.89+.11*s(t*26))
    else:
        raise ValueError(inst)
    x[-240:] *= np.linspace(1,0,240)
    return x.astype('f')


def wrap(bus, x, start=0):
    n = len(bus)
    start %= n
    k = min(len(x), n-start)
    bus[start:start+k] += x[:k]
    if k < len(x):
        bus[:len(x)-k] += x[k:]


def mix(song, bars, bpm, swing):
    n = round(SR * bars * 240 / bpm)
    dt = 60/bpm
    stereo = lambda: np.zeros((2,n),dtype='f')
    dry, room, tape = stereo(),stereo(),stereo()
    rng = np.random.default_rng(song*137)
    def note(inst, at, m=60, length=.8, volume=1, pan=0, send=.16, delay=0):
        t = at + (swing if at%1 == .5 else 0)
        onset = round((t*dt + rng.normal(0,.007))*SR)
        v = volume*rng.uniform(.91,1.065)
        x = sample(inst,m)
        release = {'bass':.053,'pad':1.54,'keys':.31,'piano':.39,
                   'guitar':.14,'flute':.19,'horn':.13,'vibes':.63}.get(inst,0)
        if release:
            end = round(length*dt*SR)
            x = x[:end+round(release*SR)].copy()
            if end < len(x):
                x[end:] *= np.linspace(1,0,len(x)-end,dtype='f')**2
        for i, gain in enumerate([1-pan,1+pan]):
            y = x * (v * np.sqrt(gain*.5))
            wrap(dry[i],y,onset)
            if send:
                wrap(room[i],y*send,onset)
            if delay:
                wrap(tape[i],y*delay,onset)
    def cycle_filter(x,cut,kind='lowpass'):
        # Let the IIR filter reach steady state before sample zero.
        return filt(np.r_[x[-6400:],x],cut,kind)[6400:]
    def render():
        # Circular send effects keep the last bar's tails across the loop point.
        for i,out in enumerate(dry):
            t = time({1:2.1,2:1.96,3:2.73,4:5.95}[song])
            ir = noise(t,rng)*np.exp(-6*t/t[-1])*(1-np.exp(-60*t))
            ir[:751+i*213] = 0
            ir /= np.linalg.norm(ir)
            wet = signal.oaconvolve(room[i],ir)
            wet[:len(ir)-1] += wet[n:]
            out += cycle_filter(cycle_filter(wet[:n],6400),220,'highpass')
            for tap in range(1,6):
                wrap(out, cycle_filter(tape[(i+tap)%2],4300/tap)*(.47**(tap-1)),
                     round((.75*tap+.016*i)*dt*SR))
            out[:] = cycle_filter(cycle_filter(out,36,'highpass'),12500)
        # Warm soft limiting, then match perceived loudness with an EBU scan.
        master = np.tanh(dry*.92).T.copy()
        # Put the codec seam at a quiet zero crossing just before the downbeat.
        window = master[-3200:-1000]
        power = np.convolve(np.sum(window**2,axis=1),np.hanning(41),'valid')
        master = np.roll(master,3200-int(power.argmin())-20,axis=0)
        cmd = ['ffmpeg','-hide_banner','-v','info','-f','f32le','-ar',str(SR),'-ac','2','-i','-']
        log = run(cmd+['-af','ebur128','-f','null','-'],input=master.tobytes(),
                  capture_output=True,check=True).stderr.decode()
        level = float(re.findall(r'I:\s+(-?[\d.]+) LUFS',log)[-1])
        target = -16.8 if song != 4 else -18.2
        gain = min(.9/abs(master).max(),10**((target-level)/20))
        print(song, n/SR, 'seconds', round(level+20*np.log10(gain),2), 'LUFS',flush=True)
        output = DEST/f'{song}.mp3'
        staging = Path(__file__).resolve().parent/f'{song}.mp3'
        run(cmd+['-v','error','-codec:a','libmp3lame','-b:a','160k',
                 '-metadata','artist=NAMI FM','-y',str(staging)],
            input=(master*gain).tobytes(),check=True)
        staging.replace(output)
    return note, render


# Bass root followed by close-position, mostly rootless, chord voicings.
CHORDS = {
    'Gmaj': [31,54,57,59,62], 'F#min':[30,52,57,61,68],
    'F#7':[30,52,58,61,67], 'Emin':[28,55,59,62,66],
    'A13':[33,55,59,61,66], 'Dmaj':[38,54,57,61,64],
    'Amin':[33,55,59,60,64], 'D13':[38,54,59,60,64],
    'Bmin':[35,54,57,61,62], 'Cmaj':[36,52,55,59,62],
    'B7':[35,54,57,60,63], 'Fmaj':[29,53,57,60,64,67],
    'Dmin':[38,53,57,60,64], 'G13':[31,53,57,59,64],
    'Gmin':[31,53,57,58,62], 'C13':[36,52,57,58,62],
    'A7':[33,55,58,61,64], 'Bbmaj':[34,53,57,60,62],
    'D7':[38,54,57,60,63], 'Fmin':[29,55,56,60,63],
    'Bb13':[34,53,56,60,62,67], 'Ebmaj':[39,55,58,62,65],
    'Abmaj':[32,55,58,60,63], 'Ddim':[38,53,56,60,62],
    'G7':[31,53,56,59,62], 'Cmin':[36,51,55,58,62],
    'C7':[36,52,55,58,63], 'Amaj':[33,52,56,59,61],
    'Eadd':[28,52,56,59,66], 'Dadd':[38,50,57,62,64]
}


def melody(note, lines, bar, inst, v, pan, delay, shift=0):
    for j,line in enumerate(lines):
        for item in line.split():
            at,pitch,duration = item.split('/')
            note(inst,4*(bar+j)+float(at),int(pitch)+shift,float(duration),
                 v*(1 if float(at)%1==0 else .87),pan,.31,delay)


def beat(note,b,song,strong):
    t = b*4
    def perc(inst,offset,v,pan=0):
        note(inst,t+offset,volume=v*strong,pan=pan,send=.035 if inst=='kick' else .125)
    if song == 1:
        for k in ([0,1.5,2.75] if b%2==0 else [0,2,2.5]):
            perc('kick',k,.64 if k%1==0 else .52)
        for k in (1,3):
            perc('sn',k+.023,.41)
            perc('rim',k,.12,-.12)
        for k in range(8):
            perc('hat',k/2,.147 if k%2==0 else .085,.24)
        if b%4==3:
            perc('brush',3.5,.15,-.36)
            perc('sn',3.75,.12)
    elif song == 2:
        for k in (0,1.5,2,3.5):
            perc('kick',k,.34 if k%1==0 else .18)
        for k in ((0,1.5,3) if b%2==0 else (1,2.5)):
            perc('rim',k,.23,-.25)
        for k in range(8):
            perc('brush',k/2-.063,.173 if k%2 else .108,.34)
        if b%2==1:
            perc('hat',3,.103,-.14)
    else:
        for k in (0,2.5):
            perc('kick',k,.38)
        for k in (1,3):
            perc('brush',k-.037,.48,-.22)
            perc('rim',k,.19)
        for k in (0,1,1.5,2,3,3.5):
            perc('ride' if k%1==0 else 'hat',k,.092 if k%1==0 else .063,.36)


def chords(note,inst,t,voicing,events,v,pan,send=.18,spread=.012):
    for pos,length,accent in events:
        for j,m in enumerate(voicing):
            note(inst,t+pos+j*spread,m,length,v*accent,
                 pan+.05*(j-1.5),send)


def platform():
    note,render = mix(1,48,96,.047)
    A = 'Gmaj F#min Emin A13 Dmaj Bmin Amin D13'
    B = 'Emin F#min Gmaj Dmaj Emin F#7 Bmin D13'
    coda = 'Gmaj F#min Emin A13 Dmaj Bmin Emin A13'
    sequence = (A+' '+A+' '+A+' '+B+' '+A+' '+coda).split()
    theme = [
        '.5/74/.45 1/78/.40 1.5/81/1.2 3/78/.38 3.5/76/.36',
        '0/73/1.45 2/69/.34 2.5/71/.38 3/73/.63',
        '0/74/.72 1/71/.32 1.5/69/1 2.75/66/.20 3/67/.76',
        '.5/64/.32 1/69/.3 1.5/71/.34 2/73/.78 3.5/69/.32',
        '0/76/.73 1/74/.3 1.5/73/.74 2.5/69/.3 3/66/.65',
        '.5/69/.35 1/71/1.43 3/74/.71',
        '0/72/.65 1/71/.32 1.5/69/1 3/67/.72',
        '.5/64/.32 1/66/.41 1.5/69/.75 3/71/.76'
    ]
    response = [
        '0/74/1 1.5/78/1 2.75/76/.2 3/78/.3 3.5/81/.4',
        '0/80/.33 .5/81/.37 1/76/1.5 3/73/.67',
        '.5/71/.36 1/74/.31 1.5/78/.87 2.75/76/.2 3/74/.36 3.5/71/.38',
        '0/69/1.65 2/73/.45 2.5/76/.6 3.5/74/.28',
        '0/78/1.06 1.5/76/.42 2/73/.36 2.5/74/1.22',
        '.5/71/.35 1/73/.73 2/74/.35 2.5/76/.4 3/78/.67',
        '0/79/.36 .5/76/.36 1/72/.39 1.5/71/.68 2.5/69/.94',
        '.5/72/.33 1/71/.96 2.5/69/.38 3/66/.34 3.5/64/.3'
    ]
    bridge = [
        '0/67/.3 .5/71/.3 1/74/1.48 3/71/.4 3.5/69/.37',
        '0/73/1 1.5/69/.38 2/66/1.21',
        '.5/67/.36 1/71/.34 1.5/74/.95 3/78/.84',
        '0/76/1.25 1.5/74/.32 2/73/.37 2.5/69/.84',
        '0/71/.35 .5/74/.36 1/78/.98 2.5/74/.32 3/71/.7',
        '0/70/.36 .5/73/.36 1/76/1.41 3/73/.76',
        '0/74/1.25 1.5/73/.38 2/71/1.25',
        '0/69/.4 .5/72/.43 1/76/.4 1.5/78/.65 2.5/76/.43 3/72/.31 3.5/69/.32'
    ]
    melody(note,theme[:4],4,'guitar',.38,.2,.15)
    melody(note,theme,8,'piano',.49,.09,.21)
    melody(note,response,16,'piano',.48,.09,.20)
    melody(note,bridge,24,'guitar',.46,.04,.22)
    melody(note,theme,32,'piano',.45,.09,.20)
    melody(note,theme,32,'vibes',.13,-.24,.25)
    melody(note,response[:4],40,'piano',.42,.09,.32)
    melody(note,['0/74/1.2 1.5/73/.38 2/69/.71','0/66/1.42 2/62/1.23',
                  '.5/67/.34 1/71/.39 1.5/74/1.42','0/73/1.15'],44,'guitar',.41,.2,.37)
    for b,sym in enumerate(sequence):
        root,*v = CHORDS[sym]
        t = b*4
        roots = CHORDS[sequence[(b+1)%48]][0]
        bass = root if root >= 31 else root+12
        if b < 4 or 24 <= b < 28 or b >= 44:
            pat = [(0,2.28,1),(2.75,.71,.63)]
        elif b%2==0:
            pat = [(0,.76,1),(1.5,.98,.81),(3,.31,.54),(3.5,.32,.67)]
        else:
            pat = [(0,1.37,.9),(2.5,.81,.72)]
        chords(note,'keys',t,v,pat,.262,-.19)
        if b < 4 or b in range(8,24) or b in range(32,44):
            for j,k in enumerate([1,2,3,2]):
                note('guitar',t+.5+j,v[k]+(12 if j==2 else 0),.32,
                     .204 if b<4 else .137,.42,.19,.11)
        if b < 4:
            note('keys',t,bass,2.42,.34,-.15,.18)
            note('vibes',t+1.5,v[2]+12,1.23,.24,.19,.36,.32)
            if b==3:
                for k in (2,2.5,3,3.25,3.5):
                    note('sn',t+k,volume=.13+.06*(k-2))
            continue
        if b in range(16,24) or b in range(28,40):
            chords(note,'pad',t,v,[(0,3.16,1)],.116,.07,.32,.041)
        if b not in (23,31,47):
            beat(note,b,1,.58 if b < 8 or b in range(24,28) or b >= 44 else 1)
        if b in (8,16,32,40):
            note('ride',t,volume=.23,pan=-.32,send=.29)
        if b!=47:
            note('bass',t,root,1.32,.48,0,.024)
            note('bass',t+1.5,root+12,.33,.31,0,.038)
            if b%2==0:
                note('bass',t+2,root+7,.62,.39,0,.024)
                note('bass',t+2.75,root,.68,.4,0,.024)
            else:
                note('bass',t+2.5,root,.65,.4,0,.024)
                note('bass',t+3.5,roots+(1 if root>roots else -1),.36,.37,0,.024)
        else:
            note('bass',t,root,1.35,.32)
    render()


def turbines():
    note,render = mix(2,48,100,.009)
    A = 'Fmaj A7 Dmin G13 Gmin C13 Fmaj C13'
    B = 'Bbmaj Amin Gmin C13 Amin D7 Gmin C13'
    sequence = ' '.join([A,A,B,A,B,A]).split()
    theme = [
        '0/69/.84 1/72/.35 1.5/76/.98 3/74/.31 3.5/72/.34',
        '0/73/1.32 1.5/70/.38 2/69/.34 2.5/67/.38 3/64/.69',
        '.5/65/.39 1/69/.32 1.5/72/1.01 3/76/.73',
        '0/74/.35 .5/71/.32 1/69/1.36 2.5/67/.72',
        '.5/65/.38 1/67/.35 1.5/70/1.12 3/69/.37 3.5/67/.31',
        '0/64/1.22 1.5/67/.32 2/69/.35 2.5/70/.39 3/72/.72',
        '0/69/.4 .5/67/.4 1/65/1.43 2.5/64/.31 3/62/.68',
        '0/60/1.38 2.5/64/.39 3/67/.38 3.5/70/.34'
    ]
    bridge = [
        '0/74/.87 1/77/.32 1.5/81/1.37 3/77/.34 3.5/74/.36',
        '0/72/.65 1/76/.41 1.5/79/.74 2.5/76/.33 3/72/.66',
        '0/70/.76 1/74/.34 1.5/77/1.22 3/74/.77',
        '0/76/1.12 1.5/74/.34 2/72/.71 3/70/.7',
        '0/69/.69 1/72/.39 1.5/76/.76 2.5/72/.38 3/69/.74',
        '0/66/.63 1/69/.38 1.5/72/.74 2.5/69/.32 3/66/.34 3.5/63/.31',
        '0/62/.39 .5/65/.39 1/67/.4 1.5/70/.72 2.5/74/.39 3/77/.79',
        '0/76/1.28 1.5/74/.39 2/70/.38 2.5/67/.4 3/64/.68'
    ]
    melody(note,theme[:4],4,'guitar',.46,.16,.22)
    melody(note,theme,8,'flute',.295,.10,.14)
    melody(note,bridge,16,'piano',.424,.07,.12)
    melody(note,theme,24,'guitar',.47,.19,.21)
    melody(note,bridge,32,'flute',.301,.05,.14)
    melody(note,bridge[:4],32,'guitar',.18,.34,.17,-12)
    melody(note,theme[:6],40,'piano',.40,.07,.29)
    melody(note,['0/69/1.27 1.5/67/.32 2/65/1.1','0/64/1.42'],46,'guitar',.44,.07,.31)
    for b,sym in enumerate(sequence):
        root,*v = CHORDS[sym]
        t = b*4
        pat = ([(0,.68,1),(1.5,.74,.86),(3,.38,.92)] if b%2==0 else
               [(0,.32,.74),(1,.92,.9),(2.5,.34,.94),(3.5,.28,.71)])
        chords(note,'guitar',t,v,pat,.274,-.31,.16,.015)
        note('guitar',t,root+12,1.39,.354,-.33)
        note('guitar',t+2,root+(7 if root>=35 else 19),1,.278,-.25)
        if b<4 or b in range(16,24) or b in range(40,48):
            for j,k in enumerate([1,2,-1,2]):
                note('guitar',t+.5+j,v[k]+(12 if j%3 else 0),.34,
                     .238 if b<4 else .168,.42,.23,.14)
        if b<4:
            note('vibes',t+1.5,v[-2]+12,1.3,.183,.04,.45,.33)
        if b in range(8,16) or b in range(28,40):
            chords(note,'keys',t,v,[(.5,.97,1),(2,1.26,.75)],.122,.32,.21,.026)
        if b in range(20,24) or b in range(32,40):
            chords(note,'pad',t,v,[(0,3.28,1)],.108,.08,.32,.023)
        if b not in (23,47):
            if b >= 4:
                beat(note,b,2,.64 if b < 8 or b in range(24,28) or b >= 44 else 1)
            note('bass',t,root,1.4,.35,0,.044)
            note('bass',t+2,root+7 if root<35 else root-5,1.32,.325,0,.038)
            if b>=4:
                note('bass',t+1.5,root+12,.29,.23,0,.051)
                if b%2 == 1:
                    note('bass',t+3.5,CHORDS[sequence[b+1]][0]+1,.32,.24,0,.037)
        else:
            note('bass',t,root,1.2,.35)
        if b in (8,16,32,40):
            note('ride',t,volume=.148,pan=-.3,send=.31)
    render()


def cafe():
    note,render = mix(3,32,75,.119)
    A = 'Fmin Bb13 Ebmaj Abmaj Ddim G7 Cmin C7'
    B = 'Abmaj G7 Cmin C7 Fmin Bb13 Ebmaj C7'
    sequence = ' '.join([A,A,B,A]).split()
    theme = [
        '.5/67/.32 1/68/.77 2/72/.39 2.5/75/.96',
        '0/74/.36 .5/72/.26 1/68/.59 2/65/1.03',
        '0/67/.78 1/70/.34 1.5/74/.33 2/77/.98 3.5/74/.27',
        '0/72/.91 1.5/70/.27 2/68/.37 2.5/67/.93',
        '.5/65/.33 1/68/.41 1.5/72/.34 2/74/1.02',
        '0/71/.91 1.5/68/.27 2/67/.38 2.5/65/.86',
        '0/63/.64 1/67/.34 1.5/70/.35 2/74/.69 3/72/.81',
        '0/70/.56 1/67/.37 1.5/64/.27 2/60/.91'
    ]
    bridge = [
        '.5/72/.29 1/75/1.1 2.5/79/.32 3/77/.44 3.5/75/.24',
        '0/74/.72 1/71/.31 1.5/68/.26 2/67/.52 3/62/.66',
        '0/63/.35 .5/67/.27 1/70/.74 2/72/.29 2.5/74/.28 3/75/.64',
        '0/76/.47 .5/75/.21 1/72/.34 1.5/70/.34 2/67/1.23',
        '.5/68/.28 1/72/.33 1.5/75/.26 2/79/.63 3/80/.52',
        '0/79/1.2 1.5/77/.23 2/74/.36 2.5/72/.31 3/68/.63',
        '0/67/.47 .5/70/.26 1/74/.59 2/77/.61 3/75/.52',
        '0/76/.94 1.5/72/.31 2/70/.6 3/67/.5'
    ]
    melody(note,theme[4:],4,'vibes',.29,.17,.184)
    melody(note,theme,8,'horn',.297,.12,.189)
    melody(note,bridge,16,'piano',.416,.06,.23)
    melody(note,theme[:6],24,'horn',.283,.12,.207)
    melody(note,['0/75/.61 1/74/.36 1.5/72/.93 3/70/.79','0/67/1.42'],30,'vibes',.31,.17,.34)
    for b,sym in enumerate(sequence):
        root,*v = CHORDS[sym]
        t = b*4
        if b%4==0:
            pat = [(0,1.42,1),(2.5,.83,.74)]
        elif b%4==1:
            pat = [(0,.72,.74),(1.5,.44,1),(2.5,1.03,.68)]
        elif b%4==2:
            pat = [(0,2.11,1),(3,.48,.67)]
        else:
            pat = [(0,.43,.72),(.5,1.33,1),(3.5,.24,.55)]
        chords(note,'keys',t,v,pat,.231,-.22,.27,.02)
        if b<4 or b in (15,23,31):
            for j,k in enumerate([-1,2,0]):
                note('piano',t+1.5+j*.5,v[k]+12,.6,.274,.32,.35,.27)
        if b in range(8,16) or b in range(24,28):
            note('guitar',t+3,v[0]+12,.34,.171,.49,.24,.27)
            note('guitar',t+3.5,v[1]+12,.33,.176,.49,.24,.26)
        fifth = root+7 if sym!='Ddim' else root+6
        if b in range(16,24):
            third = v[0] if sym not in ('Abmaj','Bb13','Fmin','G7') else v[-2]
            next_root = CHORDS[sequence[b+1]][0]
            for k,m in enumerate([root,third-12,fifth,next_root+(1 if fifth>next_root else -1)]):
                note('bass',t+k,m,.78,.394,0,.054)
        else:
            note('bass',t,root,1.52,.391,0,.047)
            note('bass',t+2,fifth if fifth < 44 else fifth-12,1.11,.36,0,.061)
            if b%2==0:
                note('bass',t+3.5,root+12,.26,.296,0,.046)
        if 2<=b<31 and b!=15:
            beat(note,b,3,.61 if b < 8 or b >= 28 else 1)
        if b in (8,16,24):
            note('ride',t,volume=.12,pan=-.3,send=.36)
    render()


def lake():
    note,render = mix(4,32,60,0)
    A = 'Amaj Amaj Dmaj Dadd F#min F#min Eadd Eadd'
    B = 'Bmin Bmin F#min F#min Dmaj Dmaj Eadd Eadd'
    sequence = ' '.join([A,A,B,A]).split()
    theme = [
        '.5/76/1.18 2/73/.83 3/71/.69',
        '0/69/2.05',
        '.5/66/.79 1.5/69/.43 2/73/1.34',
        '0/71/.77 1/69/.91 2.5/64/.89',
        '.5/68/.68 1.5/69/.32 2/73/1.21',
        '0/76/.73 1/73/.91 2/69/1.32',
        '.5/68/.84 1.5/71/.37 2/76/1.31',
        '0/78/.92 1.5/76/1.27'
    ]
    bridge = [
        '0/78/1.27 1.5/81/.33 2/78/.78 3/74/.73',
        '0/73/1.22 1.5/69/.35 2/71/1.11',
        '0/68/1.31 1.5/69/.34 2/73/1.13',
        '0/76/.76 1/78/.82 2/80/.91',
        '0/81/1.09 1.5/78/.34 2/76/1.17',
        '0/73/.91 1/74/.62 2/69/1.22',
        '0/68/.78 1/71/.8 2/76/.91 3/78/.8',
        '0/80/1.3 2/83/1.17'
    ]
    melody(note,theme,8,'piano',.318,.07,.4)
    melody(note,bridge,16,'piano',.292,.07,.47)
    melody(note,bridge,16,'vibes',.079,-.21,.4,-12)
    melody(note,theme[:6],24,'vibes',.211,.09,.43)
    melody(note,['0/68/1.47 2/71/1.31','0/76/1.12'],30,'vibes',.171,.11,.53)
    for b,sym in enumerate(sequence):
        root,*v = CHORDS[sym]
        t = b*4
        if b%2 == 0:
            chords(note,'pad',t-.57,v,[(0,7.23,1)],.182,.03,.6,.11)
            note('pad',t-.72,root,7.06,.259,-.1,.35)
            note('piano',t,root+12,3.27,.233,-.13,.56,.24)
        if b in range(4,30):
            note('piano',t+.04,v[0],1.8,.125,-.2,.48,.26)
            note('piano',t+2.03,v[1],1.8,.117,-.2,.48,.26)
        pattern = [0,1,2,3,1,2,3,2] if b%2==0 else [1,3,2,1,3,2,1,0]
        for j,k in enumerate(pattern):
            if j%2 and (b<4 or b>=28 or b%8==7):
                continue
            note('keys',t+j*.5,v[k]+12,.44,.091 if j%2==0 else .061,
                 .43*np.sin(.81*j+b),.64,.34)
        if b%2==1 and b!=31:
            note('vibes',t+2.5,v[2]+24,.81,.066,-.44,.58,.51)
            note('vibes',t+3.25,v[1]+24,.42,.074,.45,.63,.49)
    render()


if __name__ == '__main__':
    tracks = [platform, turbines, cafe, lake]
    for track in (sys.argv[1:] or ['1','2','3','4']):
        tracks[int(track)-1]()
        sample.cache_clear()
