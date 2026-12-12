#!/bin/sh
# make-loop.sh -- crossfade two pictures into a seamless 10-second looping MP4 (QuickTime-compatible).
#
#   sh make-loop.sh first.jpg second.png out.mp4
#
# Timeline: first (1.75 s) > fade 1.5 s > second (3.5 s) > fade 1.5 s > first (1.75 s), then it loops.
# Output is 1280x720; pictures of another shape are trimmed to fill the frame.
# Encoding is the plain, widely supported kind (H.264 Main, 4:2:0, Rec.709 colour tags) so QuickTime opens it.

set -e
if [ $# -ne 3 ]; then
  echo "usage: sh make-loop.sh first-picture second-picture output.mp4"
  exit 1
fi
A=$1; B=$2; OUT=$3
for f in "$A" "$B"; do
  [ -f "$f" ] || { echo "Can't find $f (run this in the folder that has your pictures)"; exit 1; }
done
ffmpeg -hide_banner -filters 2>/dev/null | grep -q ' xfade ' || {
  echo "Your ffmpeg is too old for crossfades (needs 4.3 or newer). Update it: brew upgrade ffmpeg"
  exit 1
}

FIT='scale=1280:720:force_original_aspect_ratio=increase:out_color_matrix=bt709:out_range=tv,crop=1280:720,setsar=1,fps=30,format=yuv420p'
GRAPH="[0]${FIT}[a1];[1]${FIT}[b];[2]${FIT}[a2];[a1][b]xfade=transition=fade:duration=1.5:offset=1.75[ab];[ab][a2]xfade=transition=fade:duration=1.5:offset=6.75[v]"

ffmpeg -hide_banner -loglevel error -y \
  -loop 1 -t 3.25 -i "$A" \
  -loop 1 -t 6.5  -i "$B" \
  -loop 1 -t 3.25 -i "$A" \
  -filter_complex "$GRAPH" -map "[v]" \
  -pix_fmt yuv420p -c:v libx264 -profile:v main -level 4.0 -crf 18 -preset veryfast \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -tag:v avc1 -movflags +faststart \
  "$OUT"
echo "Made $OUT"
