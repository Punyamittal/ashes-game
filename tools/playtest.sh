#!/bin/sh
# Bot-plays all chapters in parallel (dev server must be running). usage: sh tools/playtest.sh <outdir>
cd "$(dirname "$0")/.."; S="$1"; U="http://localhost:5188"; p=""
# usage: playtest.sh <outdir> ["chapter ending" ...]; at most 3 at once, five starve each other into timeouts
rm -f "$S"/p[0-3][01]
shift; [ $# = 0 ] && set -- "0 0" "1 0" "2 0" "3 0" "3 1"
n=0; for a in "$@"; do n=$((n+1)); [ $n = 4 ] && wait $p && p=""; set -- $a
SHOT_MS=100000 node tools/shot.mjs "$U/?ch=$1&one&fast&q=low&pick=$2" "jsf:tools/bot.js" "until:window.DONE" "$S/end$1$2.jpg" "js:({chapter:$1,ending:$2,done:!!window.DONE,hitsTaken:BOT.hits,steps:BOT.log,pos:G.P.p.toArray().map(Math.round)})" > "$S/p$1$2" 2>&1 & p="$p $!"; done; wait; cat "$S"/p[0-3][01]
