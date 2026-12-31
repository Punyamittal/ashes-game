#!/bin/sh
# Photographs every wildlife group inside the game: sh tools/wild-tour.sh [part]
cd "$(dirname "$0")/.."; U="http://localhost:5191/?q=${Q:-high}"; O=shots/game; export SHOT_MS=170000
P='js:G.wild.ms.toFixed(3)+" ms, peak "+G.wild.peak.toFixed(2)'
case "$1" in
2) node tools/shot.mjs "$U" jsf:tools/wildprobe.js "js:FORK({2:1,3:1})" "js:GO(2,'storm',-2,-34,4)" "js:SEE('lead1',46)" $O/lead_see.jpg "js:EYE('lead1',0,5.2,.9,.4)" $O/lead_a.jpg "js:WALK([[4,-42],[10,-50],[16,-58]],3.5)" "js:SEE('lead1',46)" $O/lead_walk.jpg "js:EYE('lead1',0,5,1.2,.4)" $O/lead_b.jpg "js:GO(2,'storm',-86,-164,4)" "js:SEE('nest',40)" $O/nest_see.jpg "js:EYE('nest',0,4.4,.8,1.2)" $O/nest_a.jpg "$P";;
4) node tools/shot.mjs "$U" jsf:tools/wildprobe.js "js:FORK({2:0,3:0})" "js:GO(2,'storm',-46,-58,9)" "js:SEE('pack',34)" $O/pack_see.jpg "js:EYE('pack',0,3.4,.9,.3)" $O/pack_a.jpg "js:EYE('pack',1,3.4,.35,.2)" $O/pack_b.jpg "js:G.wild.fell=[[-60,-78],[-52,-80],[-66,-72],[-56,-86]];1" "js:G.P.place(-50,-68,3);RUN(14)" "js:SEE('fallen',34)" $O/fallen_see.jpg "js:EYE('fallen',0,1.7,1,.4)" $O/fallen_a.jpg "$P";;
3) node tools/shot.mjs "$U" jsf:tools/wildprobe.js "js:FORK({})" "js:GO(3,'summit',30,-236,5)" "js:SEE('crag',34)" $O/ibex_see.jpg "js:EYE('crag',0,3.6,1.1,.4)" $O/ibex_a.jpg "js:EYE('crag',2,3.6,.5,.4)" $O/ibex_b.jpg "js:EYE('peakEagle',0,3.6,.8,.8)" $O/eagle_a.jpg "js:SEE('peakEagle',34)" $O/eagle_see.jpg "$P";;
*) node tools/shot.mjs "$U" jsf:tools/wildprobe.js "js:GO(1,'day',-10,150,5)" "js:EYE('gateDeer',0,4.6,1.1,.6)" $O/deer_a.jpg "js:EYE('gateDeer',2,3.6,.9,.5)" $O/deer_b.jpg "js:SEE('gateDeer',30)" $O/deer_see.jpg "js:GO(3,'dawn',26,347,6)" "js:SEE('home',34)" $O/home_see.jpg "js:EYE('homeRavens',0,2,1,.4)" $O/home_raven.jpg "$P";;
esac 2>&1 | cut -c1-420
