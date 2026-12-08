# « Vingt ans » : vidéo TikTok 16:9 (71 s)

Court-métrage d'animation dans le style « silhouettes lumineuses la nuit » : à 20 ans une chute ne coûte presque rien,
à 40 ans elle vient de très haut, et à 20 ans chaque échec construit une marche de l'escalier.

- `film.js` : toute l'animation (personnages articulés, caméra, décors, compteurs, sous-titres) + voix off, bruitages et repères musicaux.
- `film_audio.py` : voix off ElevenLabs (Daniel, modèle v3), musique de film (piano, nappes, drone) et bruitages synchronisés, mix avec ducking.
- `render.js` : rendu image par image via Chromium. `make.sh` : chaîne complète -> `vingt_ans_16x9.mp4`.

Specs : 1920×1080, 30 i/s, H.264 High (CRF 18), AAC 320 kb/s 48 kHz, -14 LUFS, sous-titres intégrés.

## Légende TikTok proposée
> Te planter à 20 ans ne coûte presque rien. Ne jamais essayer, si. 🪜
> Tu en es à quel essai ? 👇
> #motivation #mindset #entrepreneur #20ans #reussite #nelachesrien #developpementpersonnel #pourtoi

Couverture conseillée : l'image vers 56 s (la porte qui s'ouvre en lumière).
