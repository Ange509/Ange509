"""Bande-son complète de « Vingt ans » : voix off ElevenLabs + musique de film + bruitages, synchronisés sur film.js.
Usage : python3 film_audio.py timeline.json <voice_id> <cache_dir> out.wav vo_timing.json
Clé ElevenLabs : en-tête xi-api-key (variable ELEVENLABS_API_KEY si elle existe).
"""
import json, sys, os, hashlib, subprocess, urllib.request
import numpy as np
from scipy.signal import butter, sosfilt, sawtooth, fftconvolve
from scipy.io import wavfile

tl = json.load(open(sys.argv[1]))
VOICE, CACHE, OUT, TIMING = sys.argv[2], sys.argv[3], sys.argv[4], sys.argv[5]
os.makedirs(CACHE, exist_ok=True)
KEY = os.environ.get('ELEVENLABS_API_KEY', 'proxy-injected')
SR = 48000
TOTAL = tl['TOTAL']; N = int(TOTAL * SR)
t = np.arange(N) / SR
rng = np.random.default_rng(20)

def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def noise(n): return rng.standard_normal(n)
def put(buf, s, v):
    s0 = int(s * SR)
    if s0 < 0: v = v[-s0:]; s0 = 0
    n = min(len(v), len(buf) - s0)
    if n > 0: buf[s0:s0 + n] += v[:n]
def ir_make(sec, decay, lpf, seed):
    n = int(sec * SR); r = np.random.default_rng(seed).standard_normal(n) * np.exp(-np.arange(n) / SR / decay)
    r = lp(r, lpf); return r / (np.abs(r).sum() / 4)

# ---------------- voix off ----------------
MODEL = os.environ.get('MODEL', 'eleven_multilingual_v2')
V3 = MODEL == 'eleven_v3'

def synth(text, speed):
    h = hashlib.sha1(f"{VOICE}|{MODEL}|{speed}|{text}".encode()).hexdigest()[:16]
    mp3 = os.path.join(CACHE, h + '.mp3')
    if not os.path.exists(mp3):
        vs = {"stability": 0.5, "similarity_boost": 0.8} if V3 else \
             {"stability": 0.42, "similarity_boost": 0.8, "style": 0.35, "speed": speed}
        body = json.dumps({"text": text, "model_id": MODEL, "language_code": "fr", "voice_settings": vs}).encode()
        req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
                                     data=body, headers={"xi-api-key": KEY, "Content-Type": "application/json"})
        open(mp3, 'wb').write(urllib.request.urlopen(req, timeout=120).read())
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.int16).astype(np.float64) / 32768
    nz = np.nonzero(np.abs(a) > 3e-3)[0]
    return a[max(0, nz[0] - 480):nz[-1] + 4800] if len(nz) else a

vo = np.zeros(N); timing = []
for ln in tl['VO']:
    for sp in ((1.0,) if V3 else (0.9, 0.96, 1.03, 1.1, 1.17)):   # v3 : pas de réglage de vitesse
        a = synth(ln['text'], sp)
        if len(a) / SR <= ln['limit']: break
    if len(a) / SR > ln['limit']:  # trop long : accélère légèrement sans changer la hauteur
        r = min(1.25, len(a) / SR / ln['limit'])
        a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                          '-af', f'atempo={r:.3f}', '-f', 'f64le', '-'], input=a.tobytes(), capture_output=True, check=True).stdout, np.float64)
        sp = round(r, 2)
    put(vo, ln['t'], a)
    timing.append({'t': ln['t'], 'd': round(len(a) / SR, 2), 'text': ln['text']})
    print(f"{ln['t']:5.1f}s  {len(a)/SR:4.2f}/{ln['limit']:4.2f}s  x{sp}  {ln['text']}")
json.dump(timing, open(TIMING, 'w'), ensure_ascii=False)
vo = hp(vo, 80); vo /= np.abs(vo).max() + 1e-9
vo = np.tanh(vo * 1.4) / np.tanh(1.4)

# ---------------- musique ----------------
MU = tl['MUSIC']; D0, D1 = MU['dark']; B0, B1 = MU['build']; RES = MU['resolve']
def smooth_mask(a, b, ramp=1.0):
    return np.clip((t - a) / ramp + 1, 0, 1) * np.clip((b - t) / ramp + 1, 0, 1)
dark = lp(smooth_mask(D0 + 0.3, D1 - 0.3, 0.8), 3, 1)
resolve = lp((t > RES).astype(float), 1.2, 1)
build = lp(smooth_mask(B0, B1, 0.5) * np.clip((t - B0) / (B1 - B0), 0, 1), 3, 1)

MINOR = [[50, 57, 62, 65, 69], [46, 53, 57, 62, 65], [53, 57, 60, 65, 67], [48, 55, 60, 64, 67]]
MAJOR = [[50, 57, 62, 66, 69], [55, 59, 62, 67, 71], [47, 54, 59, 62, 66], [57, 61, 64, 69, 73]]
CH = 6.0
def chord_at(x, major): return (MAJOR if major else MINOR)[int(x // CH) % 4]

# nappe
pad_m = np.zeros(N); pad_M = np.zeros(N)
for k in range(int(TOTAL / CH) + 2):
    for buf, major in ((pad_m, False), (pad_M, True)):
        s0 = k * CH; n = int((CH + 2.5) * SR); x = np.arange(n) / SR
        v = np.zeros(n)
        for m in chord_at(s0, major):
            for det in (-0.07, 0.06):
                v += sawtooth(2 * np.pi * mtof(m + det) * x + rng.uniform(0, 6)) * 0.22
            v += np.sin(2 * np.pi * mtof(m) * x) * 0.35
        e = np.clip(x / 1.8, 0, 1) * np.clip((CH + 2.5 - x) / 2.5, 0, 1)
        put(buf, s0, v * e)
pad = lp(pad_m, 750, 4) * (1 - resolve) + lp(pad_M, 2400, 4) * resolve
pad *= (0.10 + 0.05 * build + 0.05 * resolve) * (1 - 0.75 * dark)

# drone de tension (partie 40 ans)
drone = (np.sin(2 * np.pi * 73.4 * t) + np.sin(2 * np.pi * 77.8 * t) * 0.8 + np.sin(2 * np.pi * 36.7 * t) * 0.9)
drone += lp(noise(N), 140) * 2.5
drone *= 0.06 * dark

# piano
piano = np.zeros(N)
def pnote(m, vel, dur=3.0):
    n = int(dur * SR); x = np.arange(n) / SR; f = mtof(m)
    v = sum(a * np.sin(2 * np.pi * f * k * x * (1 + 0.0004 * k * k)) * np.exp(-x * (1.2 + 0.9 * k)) for k, a in ((1, 1), (2, .45), (3, .22), (4, .1)))
    v *= np.clip(x / 0.004, 0, 1)
    v += lp(noise(n), 3000) * np.exp(-x / 0.01) * 0.05
    return v * vel
x_ = 1.6
i = 0
while x_ < TOTAL - 2.5:
    in_dark = D0 - 0.2 < x_ < D1 + 0.3
    in_build = B0 <= x_ < B1
    step = 0.375 if in_build else 0.75
    if not in_dark and (in_build or rng.random() > 0.18):
        major = x_ > RES
        notes = chord_at(x_, major)
        pat = [0, 2, 3, 4, 3, 2, 1, 2]
        m = notes[pat[i % 8]] + 12 + (12 if in_build and (i % 4 == 3) else 0)
        put(piano, x_, pnote(m, 0.16 + 0.08 * rng.random() + (0.05 if major else 0)))
        if i % 8 == 0: put(piano, x_, pnote(notes[0] - 12, 0.14, 4.0))
    x_ += step; i += 1

# scintillement final
shimmer = sum(np.sin(2 * np.pi * mtof(m) * t) for m in (86, 90, 93, 98)) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.25 * t))
shimmer = shimmer * 0.012 * resolve

music = pad + drone + piano + shimmer
music *= np.clip(t / 2.0, 0, 1) * np.clip((TOTAL - 0.2 - t) / 2.6, 0, 1)

# ---------------- bruitages ----------------
CHIMES = [62, 65, 67, 69, 72, 74, 77, 79, 81, 84, 86, 89]
chime_i = [0]
def g_step():
    n = int(0.09 * SR); x = np.arange(n) / SR
    return (lp(noise(n), 900) * np.exp(-x / 0.012) * 0.6 + np.sin(2 * np.pi * 150 * x) * np.exp(-x / 0.02) * 0.4)
def g_whoosh(d=0.38, lo=350, hi=3000):
    n = int(d * SR); x = np.arange(n) / SR; pk = d * 0.55
    e = np.where(x < pk, (x / pk) ** 2, np.exp(-(x - pk) / (d * 0.2)))
    return bp(noise(n), lo, hi) * e * 0.7
def g_slip():
    n = int(0.16 * SR); x = np.arange(n) / SR
    return hp(noise(n), 2500) * np.exp(-x / 0.05) * 0.35
def g_thud(big=False):
    d = 0.9 if big else 0.4; n = int(d * SR); x = np.arange(n) / SR
    f0 = 85 if big else 110
    v = np.sin(2 * np.pi * (45 * x + (f0 - 45) / 12 * (1 - np.exp(-12 * x)))) * np.exp(-x / (0.25 if big else 0.1))
    v += lp(noise(n), 1500 if big else 900) * np.exp(-x / (0.09 if big else 0.03)) * (0.6 if big else 0.4)
    return np.tanh(v * 1.3)
def g_land():
    return g_thud() * 0.5
def g_tick():
    n = int(0.03 * SR); x = np.arange(n) / SR
    return (np.sin(2 * np.pi * 2600 * x) * np.exp(-x / 0.004) + hp(noise(n), 3000) * np.exp(-x / 0.002) * 0.4) * 0.5
def g_boom():
    n = int(2.8 * SR); x = np.arange(n) / SR
    v = np.sin(2 * np.pi * (30 * x + 25 / 3 * (1 - np.exp(-3 * x)))) * np.exp(-x / 0.9)
    v += lp(noise(n), 220) * np.exp(-x / 0.5) * 0.8
    return np.tanh(v * 1.2) * 0.9
def g_whooshlong():
    n = int(3.4 * SR); x = np.arange(n) / SR
    e = np.sin(np.pi * np.clip(x / 3.4, 0, 1)) ** 2
    return lp(noise(n), 900) * e * 0.8 + np.sin(2 * np.pi * (60 - 25 * x / 3.4) * x) * e * 0.25
def g_pebble():
    n = int(2.6 * SR); x = np.arange(n) / SR
    f = 1900 * np.exp(-x * 0.75) + 250
    v = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.clip(x / 0.1, 0, 1) * np.exp(-x / 1.4) * 0.22
    v += hp(noise(n), 4000) * np.exp(-x / 0.8) * 0.05
    return v
def g_chime():
    m = CHIMES[min(chime_i[0], len(CHIMES) - 1)]; chime_i[0] += 1
    n = int(2.2 * SR); x = np.arange(n) / SR; f = mtof(m + 12)
    v = sum(a * np.sin(2 * np.pi * f * r * x) * np.exp(-x / d) for r, a, d in ((1, 1, .9), (2.76, .35, .35), (5.4, .15, .15)))
    return v * 0.32
def g_riser():
    n = int(2.6 * SR); x = np.arange(n) / SR; k = x / 2.6
    f = 180 * 6 ** k
    return hp(noise(n), 2000) * k ** 2 * 0.35 + np.sin(2 * np.pi * np.cumsum(f) / SR) * k ** 3 * 0.18
def g_door():
    n = int(4.5 * SR); x = np.arange(n) / SR
    v = lp(noise(n), 1800) * np.exp(-x / 0.6) * 0.5
    v += sum(np.sin(2 * np.pi * mtof(m) * x) for m in (50, 57, 62, 66, 69, 74)) * np.clip(x / 0.4, 0, 1) * np.exp(-x / 2.2) * 0.12
    return v
GEN = {'step': g_step, 'whoosh': g_whoosh, 'slip': g_slip, 'thud': g_thud, 'thudbig': lambda: g_thud(True), 'land': g_land,
       'tick': g_tick, 'boom': g_boom, 'whooshlong': g_whooshlong, 'pebble': g_pebble, 'chime': g_chime, 'riser': g_riser, 'door': g_door}
LEAD = {'whoosh': 0.2, 'whooshlong': 0.3, 'riser': 0.0}
fx = np.zeros(N)
for ev in tl['SFX']:
    put(fx, ev['t'] - LEAD.get(ev['type'], 0), GEN[ev['type']]() * ev['g'])

# ---------------- mix ----------------
IR_BIG = ir_make(3.2, 0.9, 5000, 1); IR_SMALL = ir_make(1.6, 0.45, 4500, 2)
def wet(x, ir, shift): return fftconvolve(x, np.roll(ir, shift))[:N]
env = lp(np.abs(vo), 5, 1); env = np.clip(env / (env.max() * 0.25 + 1e-9), 0, 1)
duck = 1 - 0.62 * env
mL = (music + 0.35 * wet(music, IR_BIG, 0)) * duck
mR = (music + 0.35 * wet(music, IR_BIG, 331)) * duck
fL = fx + 0.3 * wet(fx, IR_BIG, 0); fR = fx + 0.3 * wet(fx, IR_BIG, 173)
vL = vo + 0.08 * wet(vo, IR_SMALL, 0); vR = vo + 0.08 * wet(vo, IR_SMALL, 211)
out = np.stack([mL * 0.6 + fL * 0.42 + vL * 1.0, mR * 0.6 + fR * 0.42 + vR * 1.0], 1)
out /= np.percentile(np.abs(out), 99.95) + 1e-9          # niveau calé sur le corps du mix, pas sur un pic isolé
out = np.tanh(out * 0.9) / np.tanh(0.9)                  # limiteur doux
wavfile.write(OUT, SR, (out * 0.95 * 32767).astype(np.int16))
print('OK', OUT)
