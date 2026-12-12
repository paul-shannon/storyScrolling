#!/bin/sh
# tour-to-branch.sh -- forest tour video, then a slow push-in on its last frame, then a crossfade into a
# Ken Burns zoom on a branch photo. Ends framed on the branch, ready for the Photosystem II animation.
#
#   sh tour-to-branch.sh media/forestTour-fast-dougFirOnly.mp4 media/dougFirBranch.jpeg branch-intro.mp4
#
# Makes three files:
#   branch-intro.mp4        the video (QuickTime-compatible H.264)
#   branch-intro-end.png    its final frame, exactly as the video ends
#   branch-intro-end.json   where that final view sits in the original branch photo (pixels), so the
#                           interactive animation can start from the same framing
#
# Timeline: tour video > HOLD s push-in on its last frame > FADE s crossfade > branch zoom (ZOOM s)
#           > DIVE s: zoom keeps going while the picture blurs away (toward cell scale) > END_HOLD s
#
# Settings: put any of these in front of the command, e.g.
#   BRANCH_FOCUS=0.62,0.40 BRANCH_ZOOM=2.2 sh tour-to-branch.sh ...
#   HOLD=4            seconds of slow push-in on the tour's last frame before the crossfade starts
#   STILL_ZOOM=2.6    how far that push-in goes (1.0 = none)
#   STILL_FOCUS=0.5,0.5   where the push-in heads, as fractions of width,height (0,0 = top left)
#   FADE=1.5          crossfade seconds
#   ZOOM=6            seconds the branch zoom takes (the crossfade overlaps its start)
#   BRANCH_ZOOM=1.8   how far the branch zoom goes
#   BRANCH_FOCUS=0.5,0.5  the spot in the branch photo to end centred on, as fractions of the WHOLE photo
#                     (pixel x / photo width, pixel y / photo height). The opening view of the photo is
#                     placed to include it, so it works even when the photo's shape differs from the video's.
#   DIVE=4            seconds of the final dive: the zoom continues while the picture blurs (0 = no dive)
#   DIVE_ZOOM=3.5     how much further the dive zooms (times the BRANCH_ZOOM framing)
#   DIVE_BLUR=100     how blurry the dive ends (blur radius in output pixels; 0 = keep it sharp).
#                     60-100 melts the picture into a haze of its own colours.
#   DIVE_FOCUS=...    where the dive heads, whole-photo fractions like BRANCH_FOCUS (default: BRANCH_FOCUS)
#   END_HOLD=1        seconds to rest on the haze (the final frame, if there's no FINAL_IMAGE)
#   FINAL_IMAGE=ps2-still.png  optional picture to fade in after the haze (e.g. the molecule)
#   FINAL_FADE=2      seconds of that fade
#   FINAL_HOLD=2      seconds to hold the picture at the end
#   SIZE=1280x720     output size (default: the tour video's own size)
#   FPS=30            frame rate (default: the tour video's own)

set -e
[ $# -eq 3 ] || { sed -n '2,13p' "$0"; exit 1; }
VIDEO=$1; PHOTO=$2; OUT=$3
for f in "$VIDEO" "$PHOTO"; do [ -f "$f" ] || { echo "Can't find $f"; exit 1; }; done
command -v ffmpeg >/dev/null && command -v ffprobe >/dev/null || { echo "Needs ffmpeg and ffprobe"; exit 1; }

HOLD=${HOLD:-4}; STILL_ZOOM=${STILL_ZOOM:-2.6}; STILL_FOCUS=${STILL_FOCUS:-0.5,0.5}
FADE=${FADE:-1.5}; ZOOM=${ZOOM:-6}; BRANCH_ZOOM=${BRANCH_ZOOM:-1.8}; BRANCH_FOCUS=${BRANCH_FOCUS:-0.5,0.5}
END_HOLD=${END_HOLD:-1}; DIVE=${DIVE:-4}; DIVE_ZOOM=${DIVE_ZOOM:-3.5}; DIVE_BLUR=${DIVE_BLUR:-100}; DIVE_FOCUS=${DIVE_FOCUS:-$BRANCH_FOCUS}
FINAL_FADE=${FINAL_FADE:-2}; FINAL_HOLD=${FINAL_HOLD:-2}
if [ -n "$FINAL_IMAGE" ]; then [ -f "$FINAL_IMAGE" ] || { echo "Can't find $FINAL_IMAGE"; exit 1; }; else FINAL_FADE=0; fi

probe() { ffprobe -v error -select_streams v:0 -show_entries "$1" -of default=nw=1:nk=1 "$2" | head -1; }
if [ -z "$SIZE" ]; then SIZE="$(probe stream=width "$VIDEO")x$(probe stream=height "$VIDEO")"; fi
W=$(echo "$SIZE" | awk -Fx '{print int($1/2)*2}'); H=$(echo "$SIZE" | awk -Fx '{print int($2/2)*2}')
if [ -z "$FPS" ]; then FPS=$(probe stream=avg_frame_rate "$VIDEO" | awk -F/ '{r=($2>0)?$1/$2:$1; printf "%d", r+0.5}'); fi
[ "$FPS" -gt 0 ] 2>/dev/null || FPS=30
VDUR=$(probe format=duration "$VIDEO")
[ -n "$VDUR" ] || VDUR=$(ffprobe -v error -show_entries format=duration -of default=nw=1:nk=1 "$VIDEO")

TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
# The tour's last frame, as a still.
ffmpeg -v error -y -sseof -1 -i "$VIDEO" -update 1 -q:v 1 "$TMP/last.png"

# Frame counts and the moment the crossfade starts.
eval "$(awk -v f="$FPS" -v v="$VDUR" -v h="$HOLD" -v fd="$FADE" -v z="$ZOOM" -v d="$DIVE" -v e="$END_HOLD" -v ff="$FINAL_FADE" 'BEGIN{
  vf=int(v*f+0.5); sf=int((h+fd)*f+0.5); zf=int(z*f+0.5); df=int(d*f+0.5); bf=zf+df+int((e+ff)*f+0.5)
  off=(vf+sf)/f - fd
  printf "VFRAMES=%d STILL_FRAMES=%d ZOOM_FRAMES=%d DIVE_FRAMES=%d BRANCH_FRAMES=%d OFFSET=%.4f OFFSET2=%.4f\n", vf, sf, zf, df, bf, off, off + bf/f - ff }')"

SX=${STILL_FOCUS%,*}; SY=${STILL_FOCUS#*,}; BX=${BRANCH_FOCUS%,*}; BY=${BRANCH_FOCUS#*,}
DX=${DIVE_FOCUS%,*}; DY=${DIVE_FOCUS#*,}
UW=$((W*4)); UH=$((H*4))   # zoom on a 4x copy so the motion is smooth, not jittery

# The branch photo rarely has the video's shape. Take the largest video-shaped piece of it, sliding that
# piece toward the focus point (focus at the top of the photo -> piece at the top), so the focus is inside.
PW=$(probe stream=width "$PHOTO"); PH=$(probe stream=height "$PHOTO")
eval "$(awk -v pw="$PW" -v ph="$PH" -v w="$W" -v h="$H" -v fx="$BX" -v fy="$BY" -v dx="$DX" -v dy="$DY" 'BEGIN{
  if (pw/ph > w/h) { ch=ph; cw=int(ph*w/h/2)*2 } else { cw=pw; ch=int(pw*h/w/2)*2 }
  ox=int(fx*(pw-cw)); oy=int(fy*(ph-ch))
  printf "CW=%d CH=%d OX=%d OY=%d BXB=%.4f BYB=%.4f DXB=%.4f DYB=%.4f\n", cw, ch, ox, oy, (fx*pw-ox)/cw, (fy*ph-oy)/ch, (dx*pw-ox)/cw, (dy*ph-oy)/ch }')"
BAND="crop=${CW}:${CH}:${OX}:${OY},scale=${UW}:${UH},setsar=1"

# Fill the frame (trim to shape), on a high-res copy for the zooms.
COVER="scale=${UW}:${UH}:force_original_aspect_ratio=increase,crop=${UW}:${UH},setsar=1"
# Eased zoom from 1 to ZEND over N frames, drifting from the centre to focus (FX,FY), then holding.
kenburns() {  # $1=ZEND $2=N(zoom frames) $3=D(total frames) $4=FX $5=FY
  P="(1-cos(PI*min(on/($2-1)\,1)))/2"
  echo "zoompan=z='1+($1-1)*$P':x='max(0\,min(iw-iw/zoom\,(0.5+($4-0.5)*$P)*iw-iw/zoom/2))':y='max(0\,min(ih-ih/zoom\,(0.5+($5-0.5)*$P)*ih-ih/zoom/2))':d=$3:s=${W}x${H}:fps=${FPS}"
}
TAIL="setsar=1,format=yuv420p,settb=1/${FPS}0"

# Branch: the same eased zoom and drift, then the dive: zoom on by DIVE_ZOOM, accelerating, while a blur
# ramps up (the blur strength is stepped frame by frame through a sendcmd script).
if [ "$DIVE_FRAMES" -gt 0 ]; then DF=$DIVE_FRAMES; DZ=$DIVE_ZOOM; else DF=1; DZ=1; fi
branchzoom() {
  P1="(1-cos(PI*min(on/($ZOOM_FRAMES-1)\,1)))/2"
  P2="pow(max(0\,min((on-$ZOOM_FRAMES)/$DF\,1))\,2)"
  P3="(1-cos(PI*max(0\,min((on-$ZOOM_FRAMES)/$DF\,1))))/2"
  CX="if(lt(on\,$ZOOM_FRAMES)\,0.5+($BXB-0.5)*$P1\,$BXB+($DXB-$BXB)*$P3)"
  CY="if(lt(on\,$ZOOM_FRAMES)\,0.5+($BYB-0.5)*$P1\,$BYB+($DYB-$BYB)*$P3)"
  echo "zoompan=z='if(lt(on\,$ZOOM_FRAMES)\,1+($BRANCH_ZOOM-1)*$P1\,$BRANCH_ZOOM*(1+($DZ-1)*$P2))':x='max(0\,min(iw-iw/zoom\,($CX)*iw-iw/zoom/2))':y='max(0\,min(ih-ih/zoom\,($CY)*ih-ih/zoom/2))':d=$BRANCH_FRAMES:s=${W}x${H}:fps=${FPS}"
}
awk -v f="$FPS" -v z="$ZOOM_FRAMES" -v d="$DIVE_FRAMES" -v b="$DIVE_BLUR" 'BEGIN{
  for (i = 0; i <= d; i++) { s = (d>0 ? b*(i/d)^2 : 0); printf "%.4f gblur@dive sigma %.2f, gblur@dive sigmaV %.2f;\n", (z+i)/f, s, s } }' > "$TMP/dive.cmd"
DIVEFX="sendcmd=f='$TMP/dive.cmd',gblur@dive=sigma=0:steps=4"

GRAPH="[0:v]scale=${W}:${H}:force_original_aspect_ratio=increase:out_color_matrix=bt709:out_range=tv,crop=${W}:${H},setsar=1,fps=${FPS},trim=end_frame=${VFRAMES},${TAIL}[tour];
[1:v]${COVER},$(kenburns "$STILL_ZOOM" "$STILL_FRAMES" "$STILL_FRAMES" "$SX" "$SY"),${TAIL}[still];
[2:v]${BAND},$(branchzoom),${DIVEFX},${TAIL}[branch];
[tour][still]concat=n=2:v=1:a=0,${TAIL}[lead];
[lead][branch]xfade=transition=fade:duration=${FADE}:offset=${OFFSET},${TAIL}[main]"
if [ -n "$FINAL_IMAGE" ]; then
  GRAPH="$GRAPH;
[3:v]scale=${W}:${H}:force_original_aspect_ratio=increase:out_color_matrix=bt709:out_range=tv,crop=${W}:${H},fps=${FPS},${TAIL}[fin];
[main][fin]xfade=transition=fade:duration=${FINAL_FADE}:offset=${OFFSET2},format=yuv420p[v]"
  set -- -loop 1 -t "$(awk -v a="$FINAL_FADE" -v b="$FINAL_HOLD" 'BEGIN{print a+b+1}')" -i "$FINAL_IMAGE"
else
  GRAPH="$GRAPH;
[main]format=yuv420p[v]"
  set --
fi

ffmpeg -hide_banner -loglevel error -y \
  -i "$VIDEO" -i "$TMP/last.png" -i "$PHOTO" "$@" \
  -filter_complex "$GRAPH" -map "[v]" -an -t "$(awk -v o="${OFFSET2}" -v ff="$FINAL_FADE" -v fh="$FINAL_HOLD" -v img="$FINAL_IMAGE" 'BEGIN{ if (img=="") print 1e6; else print o+ff+fh }')" \
  -pix_fmt yuv420p -c:v libx264 -profile:v main -level 4.1 -crf 18 -preset veryfast \
  -color_range tv -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -tag:v avc1 -movflags +faststart "$OUT"

BASE=${OUT%.*}
ffmpeg -v error -y -sseof -0.5 -i "$OUT" -update 1 "$BASE-end.png"

# Where the final view sits in the original photo, for lining up the animation.
awk -v pw="$PW" -v ph="$PH" -v cw="$CW" -v ch="$CH" -v ox="$OX" -v oy="$OY" -v z="$BRANCH_ZOOM" -v dz="$DZ" -v fx="$DXB" -v fy="$DYB" -v img="$PHOTO" 'BEGIN{
  z=z*dz; vw=cw/z; vh=ch/z
  x=fx*cw-vw/2; if (x<0) x=0; if (x>cw-vw) x=cw-vw
  y=fy*ch-vh/2; if (y<0) y=0; if (y>ch-vh) y=ch-vh
  printf "{\n  \"photo\": \"%s\",\n  \"photoSize\": [%d, %d],\n  \"finalView\": {\"x\": %.0f, \"y\": %.0f, \"width\": %.0f, \"height\": %.0f}\n}\n", img, pw, ph, ox+x, oy+y, vw, vh
}' > "$BASE-end.json"

echo "Made $OUT ($(probe format=duration "$OUT" | awk '{printf "%.1f", $1}') s, ${W}x${H}, ${FPS} fps)"
echo "     $BASE-end.png  (final frame)"
echo "     $BASE-end.json (final view in the photo: $(tr -d '\n ' < "$BASE-end.json" | sed 's/.*finalView"://; s/}}$/}/'))"
