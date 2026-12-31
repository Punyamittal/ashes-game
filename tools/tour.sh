#!/bin/sh
# Contact sheets of every chapter. usage: sh tools/tour.sh <outdir>
cd "$(dirname "$0")/.."; S="$1"; U="http://localhost:5188"
node tools/shot.mjs "$U/?ch=0" wait:3500 "$S/a1.jpg" wait:4200 "$S/a2.jpg" "js:G.skip=true" "until:!G.cineOn" wait:2500 "$S/a3.jpg" > "$S/l0" 2>&1 & p="$!"
node tools/shot.mjs "$U/?ch=1" wait:4500 "$S/b1.jpg" "js:G.skip=true" "until:!G.cineOn" wait:1500 "$S/b2.jpg" "js:G.P.place(1.6,99,3.14)" "until:G.cineOn" wait:2500 "$S/b3.jpg" > "$S/l1" 2>&1 & p="$p $!"
node tools/shot.mjs "$U/?ch=2" wait:11000 "$S/c1.jpg" "js:G.skip=true" "until:!G.cineOn" wait:300 "js:G.P.place(-8,6,3.14)" wait:1200 "js:G.P.place(-55,-62,3.14)" wait:3500 "$S/c2.jpg" > "$S/l2" 2>&1 & p="$p $!"
node tools/shot.mjs "$U/?ch=3" wait:500 "js:G.skip=true" "until:!G.cineOn" wait:300 "js:G.P.place(54,-254,3.14)" wait:500 "js:G.enemies.forEach(e=>e.hurt(999,{x:0,y:0,z:-1},9,'push'))" wait:1200 "$S/d1.jpg" wait:1800 "js:G.P.place(6,-360,3.14)" "until:G.cineOn" wait:5500 "$S/d2.jpg" "js:G.skip=true" "until:!G.cineOn" wait:2500 "$S/d3.jpg" wait:4000 "$S/d4.jpg" > "$S/l3" 2>&1 & p="$p $!"
wait $p; grep -hE "LOG|ERR|TIMEOUT" "$S"/l[0-3]; cd "$S"
sheet(){ o=$1; shift; ffmpeg -v error -y -i $1 -i $2 -i $3 -i $4 -i $5 -i $6 -filter_complex "[0]scale=800:-1[a];[1]scale=800:-1[b];[2]scale=800:-1[c];[3]scale=800:-1[d];[4]scale=800:-1[e];[5]scale=800:-1[f];[a][b]hstack[x];[c][d]hstack[y];[e][f]hstack[z];[x][y][z]vstack=3" $o; }
sheet s1.jpg a1.jpg a2.jpg a3.jpg b1.jpg b2.jpg b3.jpg; sheet s2.jpg c1.jpg c2.jpg d1.jpg d2.jpg d3.jpg d4.jpg
