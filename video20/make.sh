#!/usr/bin/env bash
# « Vingt ans » : voix off + musique -> rendu image par image -> export TikTok 16:9 1080p30 (-14 LUFS)
# Usage : ./make.sh [sortie.mp4]   (clé ElevenLabs dans ELEVENLABS_API_KEY, ou injectée par le proxy)
set -euo pipefail
cd "$(dirname "$0")"
WORK="${WORK:-./build}"; OUT="${1:-./vingt_ans_16x9.mp4}"
VOICE="${VOICE:-onwK4e9ZLuTAKqWW03F9}"   # Daniel (ElevenLabs)
export MODEL="${MODEL:-eleven_v3}"
mkdir -p "$WORK"
node -e "const m=require('./film.js');console.log(JSON.stringify(m))" > "$WORK/timeline.json"
python3 film_audio.py "$WORK/timeline.json" "$VOICE" "$WORK/el_cache" "$WORK/audio.wav" "$WORK/vo_timing.json"
[ -f "$WORK/segs.txt" ] || PAGE=film.html VO_TIMING="$WORK/vo_timing.json" node render.js video "$WORK" 30 4
ffmpeg -y -v error -f concat -safe 0 -i "$WORK/segs.txt" -i "$WORK/audio.wav" -map 0:v -map 1:a \
  -vf "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=tv:out_range=tv,noise=alls=2:allf=t,format=yuv420p" \
  -c:v libx264 -profile:v high -level 4.2 -preset slow -crf 18 -maxrate 10M -bufsize 20M -g 60 -keyint_min 30 -r 30 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -af "loudnorm=I=-14:TP=-1.5:LRA=11,aresample=48000,alimiter=limit=0.62:level=false" -c:a aac -b:a 320k -ar 48000 -movflags +faststart -shortest "$OUT"
echo "OK -> $OUT"
