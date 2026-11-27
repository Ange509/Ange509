"""Bande-son 100 % synthétisée : musique + bruitages synchronisés sur les événements de video.js.
Usage : node -e "..." > timeline.json ; python3 audio.py timeline.json out.wav
"""
import json, sys
import numpy as np
from scipy.signal import butter, sosfilt, sawtooth, fftconvolve

SR = 48000
rng = np.random.default_rng(7)
tl = json.load(open(sys.argv[1]))
TOTAL = tl['TOTAL']; SFX = tl['SFX']; MARKS = tl['MARKS']
N = int(TOTAL * SR) + SR
t = np.arange(N) / SR


def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b, o=2): return sosfilt(butter(o, [a, b], 'band', fs=SR, output='sos'), x)
def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def noise(n): return rng.standard_normal(n)
def env_ar(n, a, r):  # attaque/relâchement exponentiel
    x = np.arange(n) / SR
    return np.minimum(1, x / max(a, 1e-4)) * np.exp(-np.maximum(0, x - a) / r)


# ---------------- musique ----------------
BEAT = 0.6  # 100 BPM
start = [m['t'] for m in MARKS]
S_RIEN, S_RESULT, S_IDEE, S_CTA = start[14], start[22], start[24], start[25]
DROP1 = S_RIEN + 1.38

CHORDS = [([53, 57, 60, 64], 41), ([57, 60, 64, 67], 45), ([55, 59, 60, 64], 48), ([55, 59, 62, 64], 43)]
CH_LEN = 8 * BEAT

def section_gain(x):
    """1 = groove complet, 0 = pas de batterie."""
    g = np.ones_like(x)
    g[x < 13.2] = 0
    g[(x >= S_RIEN) & (x < DROP1)] = 0
    g[(x >= S_RESULT) & (x < S_IDEE)] = 0
    return g

# pad
pad = np.zeros(N)
for k in range(int(TOTAL / CH_LEN) + 2):
    notes, _ = CHORDS[k % 4]
    s0 = int(k * CH_LEN * SR); n = int((CH_LEN + 1.2) * SR)
    if s0 >= N: break
    n = min(n, N - s0); x = np.arange(n) / SR
    v = np.zeros(n)
    for m in notes:
        for det in (-0.08, 0.0, 0.07):
            f = mtof(m + det)
            v += sawtooth(2 * np.pi * f * x + rng.uniform(0, 6)) * 0.33
    e = np.minimum(1, x / 0.6) * np.clip((CH_LEN + 1.2 - x) / 1.2, 0, 1)
    pad[s0:s0 + n] += v * e
pad_dark = lp(pad, 700, 4); pad_open = lp(pad, 2600, 4)
openness = np.clip(section_gain(t) * 0.7 + (t > S_IDEE) * 0.3, 0, 1)
openness = lp(openness, 2, 1)
pad = pad_dark * (1 - openness) + pad_open * openness
pad *= 0.11

# basse
bass = np.zeros(N)
for b in range(int(TOTAL / BEAT) + 1):
    bt = b * BEAT; k = int(bt // CH_LEN)
    root = CHORDS[k % 4][1]
    s0 = int(bt * SR); n = int(0.55 * SR)
    if s0 + n >= N: break
    x = np.arange(n) / SR
    bass[s0:s0 + n] += np.sin(2 * np.pi * mtof(root) * x) * env_ar(n, 0.01, 0.35) * (0.6 if b % 2 else 1.0)
bass = lp(np.tanh(bass * 1.6), 400) * 0.22

# kick + hats + arpège
kick = np.zeros(N); hats = np.zeros(N); arp = np.zeros(N); duck = np.ones(N)
kn = int(0.4 * SR); kx = np.arange(kn) / SR
kick_s = np.sin(2 * np.pi * (45 * kx + (110 / 18) * (1 - np.exp(-18 * kx)))) * np.exp(-kx / 0.16)
kick_s += hp(noise(kn), 2000) * np.exp(-kx / 0.006) * 0.25
hn = int(0.06 * SR); hat_s = hp(noise(hn), 7000, 4) * np.exp(-np.arange(hn) / SR / 0.018)
an = int(0.35 * SR); ax = np.arange(an) / SR
for b in range(int(TOTAL / (BEAT / 2)) + 1):
    bt = b * BEAT / 2; s0 = int(bt * SR)
    if s0 + kn >= N: break
    g = section_gain(np.array([bt]))[0]
    if g == 0: continue
    if b % 2 == 0:
        kick[s0:s0 + kn] += kick_s
        d = 1 - 0.55 * np.exp(-kx / 0.12); duck[s0:s0 + kn] = np.minimum(duck[s0:s0 + kn], d)
    elif bt > 19.8:
        hats[s0:s0 + hn] += hat_s
    if bt > 22.4:
        k = int(bt // CH_LEN); notes = CHORDS[k % 4][0]
        m = notes[[0, 2, 1, 3, 2, 1, 3, 2][b % 8]] + 12
        f = mtof(m)
        tone = (np.sin(2 * np.pi * f * ax) + 0.3 * np.sin(4 * np.pi * f * ax)) * env_ar(an, 0.004, 0.11)
        arp[s0:s0 + an] += tone
kick *= 0.5; hats *= 0.07; arp = lp(arp, 3500) * 0.05
music = (pad + arp) * duck + bass * duck + kick + hats
fade = np.clip((TOTAL - 0.4 - t) / 2.2, 0, 1) ** 1.5
music *= fade * np.clip(t / 0.05, 0, 1)

# ---------------- bruitages ----------------
def s_whoosh(dur=0.55, lo=300, hi=3500, peak=0.6):
    n = int(dur * SR); x = np.arange(n) / SR
    nz_ = bp(noise(n), lo, hi)
    e = np.where(x < dur * peak, (x / (dur * peak)) ** 2, np.exp(-(x - dur * peak) / (dur * 0.18)))
    return nz_ * e * 0.9, np.linspace(-0.6, 0.6, n)

def s_impact():
    n = int(1.4 * SR); x = np.arange(n) / SR
    boom = np.sin(2 * np.pi * (38 * x + (90 / 9) * (1 - np.exp(-9 * x)))) * np.exp(-x / 0.45)
    crack = lp(noise(n), 2500) * np.exp(-x / 0.05) * 0.5
    return np.tanh((boom + crack) * 1.4) * 0.9, None

def s_pop():
    n = int(0.12 * SR); x = np.arange(n) / SR
    f = 950 * np.exp(-x * 12) + 380
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-x / 0.035) * 0.6, None

def s_tick():
    n = int(0.03 * SR); x = np.arange(n) / SR
    return hp(noise(n), 3000) * np.exp(-x / 0.004) * 0.6, None

def s_click():
    n = int(0.08 * SR); x = np.arange(n) / SR
    v = np.sin(2 * np.pi * 2200 * x) * np.exp(-x / 0.008) + hp(noise(n), 2500) * np.exp(-x / 0.003) * 0.6
    v[int(0.03 * SR):] += (np.sin(2 * np.pi * 1600 * x) * np.exp(-x / 0.008))[:n - int(0.03 * SR)] * 0.6
    return v * 0.7, None

def s_toggle():
    v, _ = s_click(); n = int(0.15 * SR); x = np.arange(n) / SR
    out = np.sin(2 * np.pi * 1320 * x) * env_ar(n, 0.003, 0.05) * 0.35
    out[:len(v)] += v
    return out, None

def s_send():
    n = int(0.18 * SR); x = np.arange(n) / SR
    f = 500 + 900 * (x / x[-1]) ** 1.5
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ar(n, 0.01, 0.06) * 0.5, None

def s_strike():
    v, p = s_whoosh(0.22, 2000, 9000, 0.3); return v * 0.6, p

def s_success():
    n = int(1.2 * SR); x = np.arange(n) / SR; v = np.zeros(n)
    for i, m in enumerate([88, 95]):
        o = int(i * 0.09 * SR); xx = x[:n - o]
        v[o:] += (np.sin(2 * np.pi * mtof(m) * xx) + 0.25 * np.sin(2 * np.pi * mtof(m) * 2.76 * xx)) * np.exp(-xx / 0.35)
    return v * 0.35, None

def s_riser(dur=1.4):
    n = int(dur * SR); x = np.arange(n) / SR
    f = 200 * (8 ** (x / dur))
    v = hp(noise(n), 1500) * (x / dur) ** 2 * 0.5 + np.sin(2 * np.pi * np.cumsum(f) / SR) * (x / dur) ** 3 * 0.25
    return v, np.sin(x * 9) * 0.5

GEN = {
    'whoosh': lambda: s_whoosh(), 'whooshfast': lambda: s_whoosh(0.22, 600, 6000, 0.7),
    'swish': lambda: s_whoosh(0.4, 1500, 8000, 0.5), 'swishlong': lambda: s_whoosh(0.95, 400, 5000, 0.55),
    'impact': s_impact, 'pop': s_pop, 'tick': s_tick, 'click': s_click, 'toggle': s_toggle,
    'send': s_send, 'strike': s_strike, 'success': s_success, 'riser': lambda: s_riser(2.6),
}
L_ = np.zeros(N); R_ = np.zeros(N)
for ev in SFX:
    v, pan = GEN[ev['type']]()
    v = v * ev['g']
    # les whooshs démarrent un peu avant l'image pour « arriver » avec elle
    lead = {'whoosh': 0.33, 'whooshfast': 0.15, 'swish': 0.2, 'swishlong': 0.5, 'strike': 0.07, 'riser': 0.0}.get(ev['type'], 0)
    s0 = max(0, int((ev['t'] - lead) * SR)); n = min(len(v), N - s0)
    if n <= 0: continue
    pan = np.zeros(len(v)) if pan is None else pan
    L_[s0:s0 + n] += v[:n] * np.sqrt(0.5 * (1 - pan[:n]))
    R_[s0:s0 + n] += v[:n] * np.sqrt(0.5 * (1 + pan[:n]))

# réverbe légère sur les bruitages
irn = int(1.3 * SR); ir = noise(irn) * np.exp(-np.arange(irn) / SR / 0.35); ir = lp(ir, 5000); ir /= np.abs(ir).sum() / 6
wetL = fftconvolve(L_, ir)[:N]; wetR = fftconvolve(R_, ir * np.roll(np.ones(1), 0))[:N]
sfxL = L_ + 0.18 * wetL; sfxR = R_ + 0.18 * wetR

# légère largeur stéréo sur la musique
mL = music + 0.15 * np.roll(pad_open * 0.11 * duck, int(0.011 * SR))
mR = music - 0.15 * np.roll(pad_open * 0.11 * duck, int(0.011 * SR))
# voix off optionnelle : présence + compression douce + ducking musique/bruitages
vo = np.zeros(N); duckv = np.ones(N); duckfx = np.ones(N)
if len(sys.argv) > 3:
    from scipy.io import wavfile as _wf
    _sr, v = _wf.read(sys.argv[3]); v = v.astype(np.float64) / 32768
    v = hp(v, 90); v = v + 0.35 * bp(v, 2500, 6000)          # coupe le grave, ajoute de la présence
    v = np.tanh(v * 2.2) / np.tanh(2.2)                      # compression douce
    vo[:len(v)] = v[:N]
    env = lp(np.abs(vo), 6, 1); env = np.clip(env / (env.max() * 0.25 + 1e-9), 0, 1)
    duckv = 1 - 0.6 * env; duckfx = 1 - 0.35 * env
    vo_rev = fftconvolve(vo, ir)[:N] * 0.06
    vo = vo + vo_rev
out = np.stack([mL * 0.9 * duckv + sfxL * 0.55 * duckfx + vo * 0.95,
                mR * 0.9 * duckv + sfxR * 0.55 * duckfx + vo * 0.95], axis=1)[:int(TOTAL * SR)]
out = np.tanh(out / (np.abs(out).max() + 1e-9) * 1.3) * 0.89
from scipy.io import wavfile
wavfile.write(sys.argv[2], SR, (out * 32767).astype(np.int16))
print('ok', out.shape[0] / SR, 's')
