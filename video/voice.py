"""Voix off française calée scène par scène.
Usage :
  python3 voice.py timeline.json kokoro-v1.0.onnx voices-v1.0.bin out.wav      (Kokoro, hors ligne)
  python3 voice.py timeline.json elevenlabs:<voice_id> <dossier_cache> out.wav   (ElevenLabs ; clé dans l'en-tête xi-api-key,
      lue depuis la variable ELEVENLABS_API_KEY si elle existe)
"""
import json, sys
import numpy as np
from scipy.signal import resample_poly

tl = json.load(open(sys.argv[1]))
TOTAL = tl['TOTAL']; START = [m['t'] for m in tl['MARKS']]
END = START[1:] + [TOTAL]
SR = 48000
EL = sys.argv[2].startswith('elevenlabs:')
if EL:
    import hashlib, os, subprocess, urllib.request
    VOICE_ID = sys.argv[2].split(':', 1)[1]; CACHE = sys.argv[3]; os.makedirs(CACHE, exist_ok=True)
    KEY = os.environ.get('ELEVENLABS_API_KEY', 'proxy-injected')

    def synth(text, speed):
        sp = round(min(1.2, max(0.7, speed)), 2)
        h = hashlib.sha1(f"{VOICE_ID}|{sp}|{text}".encode()).hexdigest()[:16]
        mp3 = os.path.join(CACHE, h + '.mp3')
        if not os.path.exists(mp3):
            body = json.dumps({"text": text, "model_id": "eleven_multilingual_v2", "language_code": "fr",
                               "voice_settings": {"stability": 0.5, "similarity_boost": 0.75, "style": 0.25, "speed": sp}}).encode()
            req = urllib.request.Request(f"https://api.elevenlabs.io/v1/text-to-speech/{VOICE_ID}?output_format=mp3_44100_128",
                                         data=body, headers={"xi-api-key": KEY, "Content-Type": "application/json"})
            open(mp3, 'wb').write(urllib.request.urlopen(req, timeout=120).read())
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', mp3, '-f', 's16le', '-ac', '1', '-ar', '24000', '-'],
                             capture_output=True, check=True).stdout
        return np.frombuffer(raw, np.int16).astype(np.float64) / 32768, 24000
    SPEEDS = (1.0, 1.08, 1.15, 1.2)
else:
    from kokoro_onnx import Kokoro
    k = Kokoro(sys.argv[2], sys.argv[3])
    def synth(text, speed): return k.create(text, voice='ff_siwis', speed=speed, lang='fr-fr')
    SPEEDS = (1.08, 1.15, 1.22, 1.3, 1.38)

# (index de scène, décalage en s, texte, fin max relative à la scène suivante)
VO = [
    (0, 0.05, "Cette vidéo… personne ne l’a animée.", 0.2),
    (1, 0.25, "Pas de logiciel. Pas de monteur. Pas de caméra.", 0.3),
    (2, 0.30, "Juste une phrase, envoyée à une IA.", 0.0),
    (3, 0.15, "Et cinq réglages précis.", 0.0),
    (4, 0.05, "Voici exactement comment elle s’y prend.", 0.1),
    (5, 0.30, "Script. Design. Mouvement. Son. Format.", 0.0),
    (6, 0.15, "Un : le script.", 0.0),
    (7, 0.30, "Une idée par phrase. Une accroche en trois secondes. Une promesse tenue.", 0.2),
    (8, 0.30, "Sans accroche, l’attention s’effondre. Avec, elle tient.", 0.0),
    (9, 0.15, "Deux : le design.", 0.0),
    (10, 0.25, "Une palette courte. Une seule police.", 0.0),
    (11, 0.05, "Zéro bruit visuel.", 0.0),
    (12, 0.15, "Trois : le mouvement.", 0.0),
    (13, 0.40, "Ça démarre lentement, ça accélère, puis ça freine.", 0.1),
    (14, 0.10, "Rien n’apparaît…", -2.0),
    (14, 1.40, "Tout arrive.", 0.0),
    (15, 0.15, "Quatre : le son.", 0.0),
    (16, 0.30, "Un souffle. Un clic. Un impact. Calés à l’image près.", 0.1),
    (17, 0.05, "Chaque mouvement s’entend.", 0.0),
    (18, 0.15, "Cinq : le format.", 0.0),
    (19, 0.40, "Horizontal, en seize neuvièmes, et plus d’une minute.", 0.0),
    (20, 0.10, "Et là, TikTok propose le plein écran.", 0.1),
    (21, 0.40, "Les cinq réglages sont activés.", 0.0),
    (22, 0.05, "Le résultat ? Tu regardes depuis plus d’une minute.", 0.0),
    (23, 0.20, "Et tu es toujours là.", 0.0),
    (24, 0.02, "Une idée.", -2.3),
    (24, 0.72, "Un prompt.", -1.6),
    (24, 1.42, "Une vidéo.", 0.0),
    (25, 0.05, "Abonne-toi. La partie deux arrive : le prompt exact.", -0.6),
]

out = np.zeros(int(TOTAL * SR) + SR)
for idx, off, text, slack in VO:
    t0 = START[idx] + off
    limit = END[idx] + slack - t0
    for speed in SPEEDS:
        a, sr = synth(text, speed)
        nzi = np.nonzero(np.abs(a) > 2e-3)[0]
        if len(nzi): a = a[max(0, nzi[0] - 240):nzi[-1] + 2400]
        if len(a) / sr <= limit: break
    a = resample_poly(a, SR, sr)
    if len(a) / SR > limit + 0.05:  # dernier recours : accélère sans changer la hauteur
        import subprocess
        r = min(1.25, (len(a) / SR) / limit)
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f64le', '-ar', str(SR), '-ac', '1', '-i', '-',
                              '-af', f'atempo={r:.3f}', '-f', 'f64le', '-'], input=a.tobytes(), capture_output=True, check=True).stdout
        a = np.frombuffer(raw, np.float64)
    s0 = int(t0 * SR)
    out[s0:s0 + len(a)] += a[:len(out) - s0]
    print(f"{t0:6.2f}s  {len(a)/SR:4.2f}s / {limit:4.2f}s  x{speed}  {text}")

out = out[:int(TOTAL * SR)]
out /= np.abs(out).max() + 1e-9
from scipy.io import wavfile
wavfile.write(sys.argv[4], SR, (out * 0.9 * 32767).astype(np.int16))
