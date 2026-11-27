#!/usr/bin/env bash
# Pipeline complet : images -> audio -> export final optimisé TikTok (16:9 1080p30, H.264 High, AAC 48 kHz, -14 LUFS)
set -euo pipefail
cd "$(dirname "$0")"
WORK="${WORK:-./build}"
OUT="${1:-./video_tiktok_16x9.mp4}"
mkdir -p "$WORK"

[ -f "$WORK/segs.txt" ] || node render.js video "$WORK" 30 4
node -e "const m=require('./video.js');console.log(JSON.stringify(m))" > "$WORK/timeline.json"
if [ -n "${ELEVENLABS_VOICE:-}" ]; then
  python3 voice.py "$WORK/timeline.json" "elevenlabs:$ELEVENLABS_VOICE" "$WORK/el_cache" "$WORK/voice.wav"
  python3 audio.py "$WORK/timeline.json" "$WORK/audio.wav" "$WORK/voice.wav"
elif [ -n "${KOKORO_DIR:-}" ]; then
  python3 voice.py "$WORK/timeline.json" "$KOKORO_DIR/kokoro-v1.0.onnx" "$KOKORO_DIR/voices-v1.0.bin" "$WORK/voice.wav"
  python3 audio.py "$WORK/timeline.json" "$WORK/audio.wav" "$WORK/voice.wav"
else
  python3 audio.py "$WORK/timeline.json" "$WORK/audio.wav"
fi

ffmpeg -y -v error -f concat -safe 0 -i "$WORK/segs.txt" -i "$WORK/audio.wav" \
  -map 0:v -map 1:a \
  -vf "scale=in_color_matrix=bt601:out_color_matrix=bt709:in_range=tv:out_range=tv,noise=alls=2:allf=t,format=yuv420p" \
  -c:v libx264 -profile:v high -level 4.2 -preset slow -crf 16 -maxrate 16M -bufsize 32M \
  -g 60 -keyint_min 30 -r 30 \
  -colorspace bt709 -color_primaries bt709 -color_trc bt709 -color_range tv \
  -af "loudnorm=I=-14:TP=-1.0:LRA=11" -c:a aac -b:a 320k -ar 48000 \
  -movflags +faststart -shortest "$OUT"
echo "OK -> $OUT"
