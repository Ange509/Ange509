"""Pose une voix off ElevenLabs sur une vidéo existante, phrase par phrase à des instants précis.
Usage : python3 voixoff.py script.json video_in.mp4 video_out.mp4 <voice_id> <dossier_cache>
Clé : en-tête xi-api-key (variable ELEVENLABS_API_KEY si elle existe).
"""
import json, sys, os, hashlib, subprocess, urllib.request
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
from scipy.io import wavfile

script, vin, vout, VOICE, CACHE = sys.argv[1:6]
os.makedirs(CACHE, exist_ok=True)
KEY = os.environ.get('ELEVENLABS_API_KEY', 'proxy-injected')
SR = 48000
lines = json.load(open(script))
dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', vin],
                           capture_output=True, text=True).stdout)

def synth(text, speed):
    h = hashlib.sha1(f"{VOICE}|{speed}|{text}".encode()).hexdigest()[:16]
    mp3 = os.path.join(CACHE, h + '.mp3')
    if not os.path.exists(mp3):
        body = json.dumps({"text": text, "model_id": "eleven_multilingual_v2", "language_code": "fr",
                           "voice_settings": {"stability": 0.42, "similarity_boost": 0.8, "style": 0.35, "speed": speed}}).encode()
        req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128",
                                     data=body, headers={"xi-api-key": KEY, "Content-Type": "application/json"})
        open(mp3, 'wb').write(urllib.request.urlopen(req, timeout=120).read())
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'],
                         capture_output=True, check=True).stdout
    a = np.frombuffer(raw, np.int16).astype(np.float64) / 32768
    nz = np.nonzero(np.abs(a) > 3e-3)[0]
    return a[max(0, nz[0] - 480):nz[-1] + 4800] if len(nz) else a

N = int(dur * SR)
vo = np.zeros(N + SR * 2)
for i, ln in enumerate(lines):
    end = lines[i + 1]['t'] - 0.1 if i + 1 < len(lines) else dur - 0.3
    limit = end - ln['t']
    for sp in (0.9, 0.96, 1.03, 1.1, 1.17):
        a = synth(ln['text'], sp)
        if len(a) / SR <= limit: break
    s0 = int(ln['t'] * SR); vo[s0:s0 + len(a)] += a
    print(f"{ln['t']:5.1f}s  {len(a)/SR:4.2f}/{limit:4.2f}s  x{sp}  {ln['text']}")
vo = vo[:N]
# voix : coupe-bas, compression douce, petite réverbe (ambiance « conte »)
vo = sosfilt(butter(2, 80, 'high', fs=SR, output='sos'), vo)
vo /= np.abs(vo).max() + 1e-9
vo = np.tanh(vo * 1.4) / np.tanh(1.4)
irn = int(1.6 * SR); ir = np.random.default_rng(3).standard_normal(irn) * np.exp(-np.arange(irn) / SR / 0.45)
ir = sosfilt(butter(2, 4500, 'low', fs=SR, output='sos'), ir); ir /= np.abs(ir).sum() / 5
voL = vo + 0.09 * fftconvolve(vo, ir)[:N]; voR = vo + 0.09 * fftconvolve(vo, np.roll(ir, 211))[:N]
# ducking de la bande-son d'origine
raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', vin, '-vn', '-f', 's16le', '-ac', '2', '-ar', str(SR), '-'],
                     capture_output=True, check=True).stdout
bg = np.frombuffer(raw, np.int16).astype(np.float64).reshape(-1, 2) / 32768
bg = np.pad(bg, ((0, max(0, N - len(bg))), (0, 0)))[:N]
env = sosfilt(butter(1, 5, 'low', fs=SR, output='sos'), np.abs(vo)); env = np.clip(env / (env.max() * 0.25), 0, 1)
duck = (1 - 0.55 * env)[:, None]
mix = bg * duck * 0.8 + np.stack([voL, voR], 1) * 0.55
mix /= np.abs(mix).max() + 1e-9
tmp = vout + '.wav'
wavfile.write(tmp, SR, (mix * 0.95 * 32767).astype(np.int16))
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', vin, '-i', tmp, '-map', '0:v', '-map', '1:a', '-c:v', 'copy',
                '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000',
                '-movflags', '+faststart', '-shortest', vout], check=True)
os.remove(tmp)
print('OK ->', vout)
