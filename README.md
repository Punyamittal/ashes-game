# Ashes of Highmere
3D story action game for Chrome. Three.js (PBR, HDR, SSAO, bloom, depth of field) + Rapier physics.

**Play:** double-click `play.bat`, or `npm install` then `npm run dev` and open http://localhost:5188

## Adding the cutscene videos (next stage)
1. Put `<id>.mp4` in `public/videos/`
2. Add the id to `public/videos/videos.json`, e.g. `["prologue","dragon"]`

Slots, in story order: `prologue`, `highmere`, `seal`, `golem`, `dragon`, `ending`. Missing videos are skipped; Enter skips a playing one.

## Where things are
- `src/story.js` all dialogue, cutscenes and quests
- `src/entities.js` player, spells, enemies, bosses (health, damage and speeds)
- `src/world.js` buildings, props, forest, lighting moods (`MOODS`)
- `src/terrain.js` mountains and trail; `src/anim.js` animation, faces, ragdolls; `src/cape.js` cloth capes (reads `world.wind`, m/s); `src/render.js` post-processing
- `tools/humans.py`, `tools/creatures.py` Blender character generators: `sh tools/build-models.sh hero dragon`
- `tools/mhhead.py`, `tools/prep_faces.py` heads, expressions and face textures, built from the MakeHuman CC0 pack in `tools/makehuman/` (git-ignored; only needed to rebuild characters)
- `tools/seq.html`, `tools/gait.html`, `tools/dragon.html` animation viewers: motion as rows of frames
- `tools/fetch-assets.mjs` downloads the Poly Haven assets (CC0)
- `tools/playtest.sh <dir>` bot plays every chapter and both endings (dev server running)

Jump to a chapter: `http://localhost:5188/?ch=0` to `?ch=3`
# ashes-game
