#!/bin/sh
# Bot-plays chapters on given fork paths. usage: [JOBS=1] sh tools/playpaths.sh <outdir> 000000 111111:1 111111:2 ...   (path = all four chapters, path:n = one)
# Each chapter starts with only the forks made before it saved, as in a real playthrough (forks per chapter: 0 | 1 | 2,3 | 4,5).
cd "$(dirname "$0")/.."; S="$1"; shift; U="http://localhost:5188"; rm -f "$S"/path_*; n=0
for a in "$@"; do p=${a%%:*}; case $a in *:*) cs=${a#*:};; *) cs="0 1 2 3";; esac
for c in $cs; do case $c in 0) k=0;; 1) k=1;; 2) k=2;; 3) k=4;; esac
SHOT_MS=200000 node tools/shot.mjs "$U/?ch=$c&one&fast&q=low&path=$p" "js:{localStorage.aohStory=JSON.stringify(Object.fromEntries([...'$p'].slice(0,$k).map((v,i)=>[i,+v])));window.READY=0;location.reload();1}" wait:1500 "until:window.READY" "jsf:tools/bot.js" "until:window.DONE" "until:window.DONE" "until:window.DONE" "js:({path:'$p',ch:$c,done:!!window.DONE,saved:localStorage.aohStory,hits:BOT.hits,steps:BOT.log})" > "$S/path_${p}_$c" 2>&1 &
n=$((n+1)); [ $((n%${JOBS:-1})) = 0 ] && wait; done; done; wait
grep -hE 'LOG|ERR|"path"' "$S"/path_*
