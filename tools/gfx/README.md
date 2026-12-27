# How the game gets its looks

- `public/gfx/mat`: 45 scanned surfaces, made by `materials.py`. In the game they sit in one set of layered pictures, so everything can share one material.
- `public/gfx/models/*.glb`: shapes, made by Python scripts here with Blender (`pip install bpy`) and `kit.py`. No pictures inside: a Blender material is only the name of a surface ("oak", "steel polish=0.5", "ceramic wet=0.6", "wax glow=2", "glass"). Vertex colour multiplies it (dirt, wear, dye, shade in corners).
- `node tools/gfx/pack.mjs` stores the models in fewer bytes without a visible difference. Run it before the next step.
- `node tools/gfx/index.mjs` after adding or removing files. Commit script and output together.
- In the game: `model('furniture', 'counter')` gives one geometry from node "counter" and all "counter/…"; draw it with `mesh(g, material)`, or many alike with `heap([[g, spot(x, y, z, turn)]], material)`. Low graphics may use "counter@low". Shapes from `model` are shared: never dispose or change them, clone first.
- `npx tsx tools/gfx/light.ts` (about two minutes) works out again how light bounces, into `public/gfx/light.bin`. Run it when walls, big furniture or the places of lamps change (`src/sim/layout.ts`, `src/three/lamps.ts`), and set the boxes and colours at the top of the script to match. Not needed for finer models in the same places, nor for a lamp's strength or colour. Without the file the game still runs, with plain even light in the dark.
- See one model: `npx tsx tools/photos.ts <folder> model file:node,file:node`. See the game: `npx tsx tools/photos.ts <folder> high counter,shop,…`. Pictures land in `shots/<folder>`.

## The look

A lived-in medieval shop by lamplight: dark, moody, warm lamps against blue night. Believable, as in a good modern role-playing game; stylised is fine, toy-like is not.

1. Silhouettes first. Nothing is a plain box, cylinder or cone. Timber is uneven and slightly bent, stones are cut by hand, cloth sags, metal is thin where it should be thin.
2. Real sizes, real construction: joints, pegs, hinges, rivets, stitching, rims, thickness. Ask how it would be made.
3. Every edge has a bevel that catches light. Curves are smooth (32 to 64 around for things seen close).
4. Wear tells use: paler edges where hands go, soot over lamps, dirt near the floor, chips, stains, repairs. Never the same everywhere.
5. No two neighbours alike: vary turn, size, colour and stock by a few percent.
6. Quiet colours. Natural materials, few accents; nothing saturated that is not a potion, jewel or fire.
7. Detail is grouped: calm areas beside rich ones. Clutter has a reason to be there.
8. Things stand on things: no floating, no gaps, no cutting through, no flicker from surfaces in the same place.
