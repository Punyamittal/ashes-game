#!/bin/sh
# Rebuild models in parallel: sh tools/build-models.sh hero dragon ...
cd "$(dirname "$0")/.."; BL="${BLENDER:-C:/Program Files/Blender Foundation/Blender 5.2/blender.exe}"; pids=""
for m in ${@:-hero oswin mira father mother ghoul golem dragon}; do s=humans; case $m in golem) s=golem;; dragon) s=creatures;; esac
"$BL" -b --factory-startup -noaudio --python-exit-code 3 -P tools/$s.py -- $m 2>&1 | grep -E "Error|EXPORTED|line [0-9]" & pids="$pids $!"; done; wait $pids
