# Journey notes

**Progress** is measured in stops everywhere: -1 = intro, 0 = first stop's card centred, 1.5 = halfway between the second and third. Each section is one viewport tall, so it's just viewports scrolled past the intro.

## Page (`Journey.tsx`, `JourneySteps.tsx`, `useStepKeys.ts`)
- The globe is loaded with `next/dynamic`, browser only, so three.js loads on this page alone.
- `target` is where paging is headed: -1 intro, 0..n-1 stops, n the footer. It follows the scroll position whenever no step is animating, and pressing a key again mid-flight keeps going.
- Arrow Up/Down and Page Up/Down move one stop. Wheel and touch scroll freely. Keys typed into form fields are left alone.
- `active` is the stop closest to filling the screen, -1 on the intro.
- `JourneySteps` is a dot rail on desktop and a "3 / 10" pill with a list on mobile, closed by Escape or a tap outside.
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
- **Only patches whose particles are on the GPU (`ready`) may fade in and hide the global layer**, so a region never goes sparse while loading. If a patch fails, the global layer keeps covering it.
- `hole` is the patch fading in most; the global layer hides under it.

## Globe (`JourneyGlobe.tsx`)
- Elevation is exaggerated so it reads at globe scale, and eased down in close-ups so regions don't look stretched. Pins and arcs sit on the terrain at its widest exaggeration, so in close-ups they float a hair above it.
- `COAST_STEP` holds land above the ocean (radius units), `FUZZ` is the random height spread that gives it volume, `SLOPE_BOOST` steepens slopes for lighting only.
- The light is in view space from the upper left, so the lit side always faces the reader.
- `TIERS` sets particle spacing: "high" is about 1.5M global particles plus about 300k per patch, "low" roughly a third. `DENSITY_STEPS` are the fractions drawn when frames drop.
- `PerformanceGovernor` thins a step at a time below about 38 fps on average. It ignores warm-up, and frames over 0.25s (a hidden tab, a texture upload).
- `View` is a plain object, not React state, because `useFrame` writes it many times a second. Same reason for `setUniform`.
- Close-up tilt: the camera is offset south of the stop along the surface tangent and looks at the stop.
- Elevation textures skip mipmaps because the vertex shader only reads the top level.
- `uSize` is about the particle spacing: dense, with small gaps that read as grain.
- Without a manifest there are no patches and pins sit at sea level. Without terrain the globe is a dark sphere; pins and arcs still work.
- Arcs: one dashed great-circle arc per hop, lifted by its length, drawn as the camera travels and erased scrolling back. Hops within the same place get none.
- Reduced motion freezes the active pin's ring mid-expansion.

### Shaders
- One terrain shader serves the global layer and the patches. Each particle is a lng/lat; the vertex shader reads relief (brightness, with baked hillshade and river gaps) and elevation from textures covering `uBounds`, lifts it off the sphere and lights it.
- Uniforms: `uBounds` west, south, east, north in degrees; `uSize` world-space diameter; `uSizeMul` grows particles when density is thinned; `uScale` pixels per world unit at distance 1; `uFade` share of a patch's particles shown; `uHole` bounds of the patch fading in (global layer only); `uTexel` one elevation texel in uv.
- The edge weight is 0 on the edge of the bounds and 1 from two degrees inside, so patches and the global layer cross-fade with no hard seam.
- Normals come from the elevation gradient, so slopes catch the light at the current exaggeration.
- Haze grows with distance (relative to how far the camera is from its target) and toward the limb, so far terrain recedes.
- Pins: `vState` is 0 future, 1 visited, 2 active. A dark outline keeps the white core readable over light land; the active one has a stronger glow and an expanding ring.

## Terrain data (`src/lib/globe.ts`)
- Longitude 0 faces +z. `ELEVATION_MAX_M` is the metres encoded as 255.
- `LAND_CUTOFF` relies on `scripts/generate-globe-data.mjs`, which writes water as black and keeps all land at or above 0.3.
- `scatterLand` gives each land pixel particles in proportion to its true area, jittered up to a third of a pixel past its edges for fuzzy coasts. **The result is shuffled, so any prefix is an even thinning of the whole**; the performance steps depend on that. It works in row chunks and yields between them to keep scrolling smooth.
- `rand` holds two independent randoms per particle: shading/size, and fade order.
