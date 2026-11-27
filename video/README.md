# Vidéo TikTok motion design, format 16:9 avec plein écran

Vidéo de 90 s en motion design (style glassmorphism bleu/blanc, typo cinétique, flou de mouvement),
générée entièrement par du code : chaque image est dessinée par `video.js` et la bande-son est synthétisée par `audio.py`.

## Pourquoi ce format déclenche le bouton « Plein écran »
- **Horizontal 16:9 (1920×1080)** : TikTok affiche le bouton *Plein écran*, ou *Regarder en mode paysage*, sous les vidéos horizontales.
- **Plus de 60 s** (ici 90 s) : les vidéos horizontales de plus d'une minute sont celles que TikTok met en avant pour le mode paysage.
- Le texte reste assez gros pour être lisible même en mode portrait, en bandeau au milieu de l'écran.

## Specs d'export
| Paramètre | Valeur |
|---|---|
| Résolution | 1920×1080, 30 i/s |
| Vidéo | H.264 High 4.2, CRF 16, max 16 Mb/s, BT.709 |
| Audio | AAC 320 kb/s, 48 kHz, normalisé à **-14 LUFS** (niveau TikTok) |
| Divers | `faststart`, léger grain anti-banding (les dégradés restent propres après la recompression de TikTok) |

## Publication (conseils)
1. Upload depuis l'ordinateur (tiktok.com/upload) ou depuis le téléphone, **sans** passer par l'éditeur TikTok, pour ne pas recompresser deux fois.
2. Active *« Autoriser l'upload en haute qualité »* (Paramètres → Données / Upload HD).
3. Couverture : choisis l'image de **« Juste une IA. »** (~11 s) ou de **« Tout arrive. »** (~47 s).
4. Légende proposée :
   > Cette vidéo n'a été animée par personne 🤯 Les 5 réglages qui séparent une vidéo amateur d'une vidéo pro. Partie 2 : le prompt exact 👇
   > #motiondesign #ia #claude #montagevideo #createurdecontenu
5. La voix off est incluse (voix française de synthèse Kokoro, `ff_siwis`). Le texte est dans `voice.py`, une ligne par scène.

## Modifier / régénérer
- Textes, couleurs, timings : tout est dans `video.js` (tableau `SCENES`, une entrée par scène).
- Régénérer : `KOKORO_DIR=<dossier du modèle Kokoro> ./make.sh sortie.mp4` (sans `KOKORO_DIR` : version sans voix) (nécessite Node + Playwright/Chromium, Python 3 + numpy/scipy, ffmpeg).
