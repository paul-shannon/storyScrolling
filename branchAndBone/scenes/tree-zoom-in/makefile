# tree-zoom-in: the forest tour ends on the big Douglas fir, the camera pushes in to its top, crossfades to the
# tip of a fir branch, dives in until it blurs to a haze of the photo's own colours, and Photosystem II fades in.
#   make           rebuild media/branch-intro.mp4 when a source or the script changes (needs ffmpeg)
#   make preview   this scene alone in a browser
# utils/tour-to-branch.sh assembles the video (its header lists every setting).
# source/ps2-still.png is the ps2 scene's first view, rendered from stage/pdb/1s5l.pdb with engine/ngl-scene.js.

MEDIA = media/branch-intro.mp4
include ../scene.mk

media/branch-intro.mp4: source/forestTour-fast-dougFirOnly.mp4 source/dougFirBranch.jpeg source/ps2-still.png utils/tour-to-branch.sh
	mkdir -p media
	STILL_FOCUS=0.55,0.0 BRANCH_FOCUS=0.54,0.26 BRANCH_ZOOM=2.4 DIVE_FOCUS=0.5415,0.28 DIVE=0 \
	FINAL_IMAGE=source/ps2-still.png \
	  sh utils/tour-to-branch.sh source/forestTour-fast-dougFirOnly.mp4 source/dougFirBranch.jpeg $@
