#!/usr/bin/env bash
# Corta o silêncio, limita a duração e iguala o volume dos sons gerados no ElevenLabs.
# Uso: scripts/preparar-sons.sh   (lê assets/sons-originais, grava em public/sons)
set -euo pipefail
cd "$(dirname "$0")/.."
declare -A DUR=([lance]=0.35 [captura]=0.4 [xeque]=0.8 [roque]=0.7 [promocao]=1.1 [inicio]=1.1 [fim]=2.0 [acerto]=0.9 [erro]=0.5)
declare -A PICO=([lance]=-6 [captura]=-4 [xeque]=-7 [roque]=-6 [promocao]=-8 [inicio]=-9 [fim]=-8 [acerto]=-8 [erro]=-7)
mkdir -p public/sons
for f in assets/sons-originais/*.mp3; do
  n=$(basename "$f" .mp3); d=${DUR[$n]}
  corte="silenceremove=start_periods=1:start_threshold=-38dB:start_silence=0.004,atrim=0:$d"
  pico=$(ffmpeg -hide_banner -i "$f" -af "$corte,volumedetect" -f null - 2>&1 | sed -n 's/.*max_volume: \([-0-9.]*\) dB/\1/p')
  ganho=$(awk "BEGIN{print ${PICO[$n]} - ($pico)}")
  dur=$(ffmpeg -hide_banner -i "$f" -af "$corte" -f wav - 2>/dev/null | ffprobe -v error -show_entries format=duration -of csv=p=0 -i - 2>/dev/null || true)
  ffmpeg -hide_banner -loglevel error -y -i "$f" -af "$corte,volume=${ganho}dB,areverse,afade=t=in:d=0.08,areverse" -ac 1 -ar 44100 -b:a 96k -map_metadata -1 "public/sons/$n.mp3"
  echo "$n pico $pico -> ${PICO[$n]} dB, $(ffprobe -v error -show_entries format=duration -of csv=p=0 "public/sons/$n.mp3")s, $(stat -c %s "public/sons/$n.mp3") bytes"
done
