#!/usr/bin/env bash
# Builds the "Conócenos" media from the owner's originals in docs/images/meetUs:
#   recorrido.mp4 / .webm  the walk from the street into the shop: stabilized, silent, short GOP
#                          so the /conocenos page can scrub it with the scroll smoothly
#   recorrido-inicio.jpg   first frame (poster)
#   recorrido-final.jpg    last frame: the counter and who attends
#   tienda.webp / -sm      the shop with the staff, ceiling cropped, for the home page
#   personal.webp          the staff portrait, square, for the small avatar on the home page
#   personal-retrato.webp  the staff portrait, 4:5 with the plants of the window, for /conocenos
#   ../experience/counter.webp / -sm  the counter (PC with Elite Intel, printer, staff) for the
#                          full-screen reveal of the home page
# Needs ffmpeg with libvidstab, libx264, libvpx-vp9 and libwebp.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
SRC="$ROOT/docs/images/meetUs"
OUT="$ROOT/app/frontend/public/conocenos"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$OUT"

# 1. Stabilize the whole recording first (stabilizing across the cuts below would confuse the
#    motion analysis): detect the camera shake, smooth it (about half a second each way) and
#    zoom a little so the moving edges never show.
ffmpeg -v error -y -i "$SRC/videoPuntoFisico.mp4" \
  -vf "vidstabdetect=shakiness=7:accuracy=15:result=$TMP/shake.trf" -f null -
ffmpeg -v error -y -i "$SRC/videoPuntoFisico.mp4" -an \
  -vf "vidstabtransform=input=$TMP/shake.trf:smoothing=30:zoom=5:optzoom=0:interpol=bicubic,unsharp=5:5:0.6:3:3:0.3,format=yuv420p" \
  -c:v libx264 -preset fast -crf 14 "$TMP/stable.mp4"

# 2. "Like a ghost": nobody opens the door. The recording shows the camera person's arm from
#    8.95 s to 11.4 s (opening) and 12.4 s to 13.5 s (closing); those parts go, and the camera
#    glides through the glass in a cross-dissolve, then a short fade over the second cut.
#    Kept: 0-8.95 s (street to the door), 11.4-12.4 s (first view inside), 13.5 s to the end.
#    Halving to 30 fps keeps the file small; a keyframe every 6 frames makes seeking (scroll
#    scrubbing) cheap and smooth.
ffmpeg -v error -y -i "$TMP/stable.mp4" -an -filter_complex "\
[0:v]trim=0:8.95,setpts=PTS-STARTPTS[a];\
[0:v]trim=11.4:12.4,setpts=PTS-STARTPTS[b];\
[0:v]trim=start=13.5,setpts=PTS-STARTPTS[c];\
[a][b]xfade=transition=fade:duration=0.8:offset=8.15[ab];\
[ab][c]xfade=transition=fade:duration=0.4:offset=8.75,fps=30,format=yuv420p[v]" \
  -map "[v]" -c:v libx264 -preset slow -crf 25 -g 6 -keyint_min 6 -sc_threshold 0 -movflags +faststart \
  "$OUT/recorrido.mp4"
ffmpeg -v error -y -i "$OUT/recorrido.mp4" -an \
  -c:v libvpx-vp9 -b:v 0 -crf 36 -g 6 -row-mt 1 -deadline good \
  "$OUT/recorrido.webm"

# 3. Stills from the edited video.
ffmpeg -v error -y -i "$OUT/recorrido.mp4" -frames:v 1 -q:v 3 "$OUT/recorrido-inicio.jpg"
ffmpeg -v error -y -sseof -0.05 -i "$OUT/recorrido.mp4" -update 1 -frames:v 1 -q:v 2 "$OUT/recorrido-final.jpg"

# 4. The shop photo without most of the ceiling (crop 1200x1150 from y=450), two sizes.
ffmpeg -v error -y -i "$SRC/TiendaConPersonal.jpeg" -vf "crop=1200:1150:0:450" -c:v libwebp -quality 80 "$OUT/tienda.webp"
ffmpeg -v error -y -i "$SRC/TiendaConPersonal.jpeg" -vf "crop=1200:1150:0:450,scale=640:-2" -c:v libwebp -quality 78 "$OUT/tienda-sm.webp"

# 5. The counter photo, with the sticky note on the monitor (handwritten codes) painted over as
#    blank paper first: the original must never reach the public site as is.
CLEAN="$TMP/personal-clean.png"
ffmpeg -v error -y -i "$SRC/personal.jpeg" -filter_complex "drawbox=x=88:y=1069:w=94:h=56:color=0xdedde4:t=fill,split[a][b];[b]crop=100:64:85:1066,boxblur=3:2[note];[a][note]overlay=85:1066" "$CLEAN"

# 6. The portraits: a square around the face (home avatar) and a 4:5 frame that keeps the
#    plants of the window at the top right (/conocenos).
ffmpeg -v error -y -i "$CLEAN" -vf "crop=760:760:450:560,scale=480:480" -c:v libwebp -quality 82 "$OUT/personal.webp"
ffmpeg -v error -y -i "$CLEAN" -vf "crop=860:1075:340:130,eq=contrast=1.05:saturation=1.06,scale=640:-2:flags=lanczos,unsharp=3:3:0.3"   -c:v libwebp -quality 86 "$OUT/personal-retrato.webp"

# 7. The home reveal: the counter PC showing Elite Intel, the printer and who attends, 16:9,
#    face above the caption band, with a light cool grade and vignette like the rest of the home.
XP="$ROOT/app/frontend/public/experience"
GRADE="eq=contrast=1.07:saturation=1.06:gamma=0.98,colorbalance=bs=0.06:bm=0.02:rh=0.02,vignette=PI/5"
ffmpeg -v error -y -i "$CLEAN" -vf "crop=1200:675:0:560,$GRADE,scale=1600:-2:flags=lanczos,unsharp=5:5:0.5"   -c:v libwebp -quality 84 "$XP/counter.webp"
ffmpeg -v error -y -i "$CLEAN" -vf "crop=1200:675:0:560,$GRADE,scale=960:-2:flags=lanczos,unsharp=3:3:0.3"   -c:v libwebp -quality 82 "$XP/counter-sm.webp"

ls -la "$OUT"
