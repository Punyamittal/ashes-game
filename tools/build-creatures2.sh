#!/bin/sh
# Rebuild animals one at a time: sh tools/build-creatures2.sh wolf stag ...
cd "$(dirname "$0")/.."; BL="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
for m in ${@:-wolf stag ibex raven eagle}; do "$BL" -b --factory-startup -noaudio --python-exit-code 3 -P tools/creatures2.py -- $m 2>&1 | grep -E "Error|EXPORTED|line [0-9]"; done; echo BUILD DONE
