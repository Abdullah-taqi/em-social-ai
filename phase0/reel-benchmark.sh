#!/usr/bin/env bash
# Renders a 15-second 1080x1920 Reel from five photos on one thread and reports time and memory.
# Usage: phase0/reel-benchmark.sh photo1.jpg ... photo5.jpg      (run it on the real server too)
set -euo pipefail
[ $# -eq 5 ] || { echo "Give exactly five photos"; exit 1; }
args=(); f=""
for i in 0 1 2 3 4; do
  args+=(-loop 1 -framerate 30 -t 3.4 -i "$1"); shift
  f+="[$i:v]scale=1350:2400:force_original_aspect_ratio=increase,crop=1350:2400,zoompan=z='1+0.0006*on':d=1:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=1080x1920:fps=30,format=yuv420p,settb=AVTB[v$i];"
done
f+="[v0][v1]xfade=duration=0.5:offset=2.9[a];[a][v2]xfade=duration=0.5:offset=5.8[b];[b][v3]xfade=duration=0.5:offset=8.7[c];[c][v4]xfade=duration=0.5:offset=11.6[o]"
out="$(mktemp -d)/reel.mp4"
OUT="$out" FILTER="$f" python3 - "${args[@]}" <<'PY'
import os, resource, subprocess, sys, time
t = time.time()
subprocess.run(['ffmpeg','-v','error','-y','-filter_complex_threads','1','-filter_threads','1',*sys.argv[1:],
  '-f','lavfi','-i','anullsrc=r=44100','-filter_complex',os.environ['FILTER'],'-map','[o]','-map','5:a','-shortest',
  '-c:v','libx264','-preset','veryfast','-crf','21','-threads','1','-c:a','aac','-b:a','128k','-movflags','+faststart',os.environ['OUT']], check=True)
r = resource.getrusage(resource.RUSAGE_CHILDREN)
print(f"{time.time()-t:.1f}s elapsed, {r.ru_utime+r.ru_stime:.1f}s CPU, {r.ru_maxrss//1024} MB peak memory, {os.path.getsize(os.environ['OUT'])/1e6:.1f} MB file: {os.environ['OUT']}")
PY
