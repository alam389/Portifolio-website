# Journey notes

**Progress** is measured in stops everywhere: -1 = intro, 0 = first stop's card centred, 1.5 = halfway between the second and third. Each section is one viewport tall, so it's just viewports scrolled past the intro.

## Page (`Journey.tsx`, `JourneySteps.tsx`, `useStepKeys.ts`)
- The globe is loaded with `next/dynamic`, browser only, so three.js loads on this page alone.
- `target` is where paging is headed: -1 intro, 0..n-1 stops, n the footer. It follows the scroll position whenever no step is animating, and pressing a key again mid-flight keeps going.
- Arrow Up/Down and Page Up/Down move one stop. Wheel and touch scroll freely. Keys typed into form fields are left alone.
- `active` is the stop closest to filling the screen, -1 on the intro.
- `JourneySteps` is a dot rail on desktop and a "3 / 10" pill with a list on mobile, closed by Escape or a tap outside.
- The intro text has a soft shadow in the page colour, because it crosses land on wide screens.
- Logos are dark marks, flipped to light on the dark theme.
- LinkedIn suggests 670px for its embed; it's capped so the card fits short screens.

## Flight path (`src/lib/flightPath.ts`)
Plain maths: no React, DOM or three.js. Angles in degrees unless noted.
- Globe radius is 1. `WIDE` is the camera distance for the intro; `closeness` runs from 0 there to 1 holding on a stop. `tilt` and `MAX_TILT` are radians; close shots tilt so the horizon shows. `INTRO_TURN` is how many degrees east of the first stop the intro starts, so the globe turns into place.
- **It interpolates lat/lng, not the great circle, so north stays up.** Great circles between Ontario and Asia pass near the pole, where a north-up camera would roll sideways. Longitude goes the short way round.
- Mid-flight the camera pulls out in proportion to the hop: long hops show the whole globe (a factor of 2.2 lifts all the way to `WIDE`), short Ontario hops barely lift.
- `hopEase` has flat ends, so the camera holds while a card is centred and travels only in the middle of the scroll. The curve is smootherstep.
- `pagingDuration` grows a little with distance so the globe can fly the path without whipping.
- `activeStop` stays on the last stop past the last card.

## Region patches
- A patch starts loading when the camera's target is within `PATCH_LOAD_DEG` of its region and fades in as the camera settles into a close-up inside it.
- **Only patches whose mesh and surface map have both loaded (`ready`) may fade in and hide the global mesh**, so a region never goes missing while loading. If a patch fails, the global mesh keeps covering it.
- `hole` is the patch fading in most; the global mesh hides under it.

## Globe (`JourneyGlobe.tsx`)
- Matte clay: the land is modelled in Blender (see below) and the ocean is a plain sphere of radius 1. `globeClay.ts` shades both with one shader (`WORLD`, `PATCH`, `OCEAN`) and has its own light, so there are no scene lights.
- Each mesh comes with a surface map: fine normals that replace the mesh's own, plus baked occlusion. Occlusion darkens the fill light more than the key, so creases gain depth without going black. The ocean reads it too, for soft shading along coasts.
- Longitude jumps at ±180°, so the shader passes texture gradients by hand; otherwise a seam shows there.
- Close-ups fade toward the page colour with distance, so the horizon recedes.
- `PALETTE` has a light and a dark set, so the heading stays readable on the light theme.
- The key light follows the camera, from the upper left, and drops lower in close-ups so relief casts shape.
- `LAND_HEIGHT` and `EXAGGERATION` place pins and arcs on the land. **They must match the heights in `scripts/build-clay-globe.py`.**
- The global mesh and a patch cross-fade by screen-space dithering. The global mesh drops out a degree further in than the patch starts, so the edge band overlaps instead of leaving holes.
- `View` is a plain object, not React state, because `useFrame` writes it many times a second.
- Close-up tilt: the camera is offset south of the stop along the surface tangent and looks at the stop.
- Meshes are meshopt-compressed, not Draco: three's Draco worker crashed in this build.
- Without a manifest there are no patches and pins sit at sea level. Without the meshes the globe is a bare sphere; pins and arcs still work.
- Arcs: one dashed great-circle arc per hop, lifted by its length, drawn as the camera travels and erased scrolling back. Hops within the same place get none.
- Reduced motion freezes the active pin's ring mid-expansion.

## Clay meshes (`scripts/build-clay-globe.py`)
- Runs in Blender without its window (and needs `node` for one image) and writes `public/globe/clay/`: a mesh and a surface map for the world and for each region in the manifest.
- Its inputs are the relief and elevation images in `public/globe/`; the site itself only fetches the manifest and the meshes.
- **`generate-globe-data.mjs` empties `public/globe/`, so run the Blender script after it.**
- Water vertices sit below the ocean sphere, which gives a smooth shoreline, and land rises in a rounded shoulder. Rivers and ponds are filled in.
- **The ground south of the Alberta tile (below 48°N) is partly invented.** The Banff camera looks at it, but the raster stops there. `EXTEND` takes its shape from the world raster and borrows fine ridges from the Rockies further north. The manifest's `south` is the extended mesh edge; `tile_south` is the raster's.
- Small lakes are left out of the shading and get only a narrow rim in the mesh. With a full shoulder they looked like craters.
- Elevation is smoothed only where it is quieter than its own noise, so plains are clean and ridges stay sharp.
- The exporter rounds positions to 12 bits by default, which made coasts jagged; the script raises it to 17.
- Heights and surface maps match the world's near a patch's edge, then ease into their own over `BLEND_DEG`, so there is no seam.

## Terrain data (`src/lib/globe.ts`)
- Longitude 0 faces +z.
