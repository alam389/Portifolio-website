# Racket notes

`/interests/active/badminton` shows each racket as a 3D model you can turn, with its parts, materials, dimensions and uses.

## Layout
- The page is a showroom: both rackets stand side by side on the open page, with no box around them. Picking one opens it, and the other slides away.
- Both views share one canvas of one height, so opening a racket is a camera move, not a page change. The canvas is transparent and runs the full width beside the sidebar.
- In the showroom, HTML buttons lie over the canvas and take the clicks, so touch scrolling and keyboard use are the browser's own. `showroomSpacing` in `src/lib/racketView.ts` puts each racket over the middle of its button; the buttons' width uses `SHOWROOM_WIDTH_RATIO` from the same numbers, so change them together.
- A racket turns to face you on hover or focus. Nothing moves on its own.
- An open racket is about three times longer than it is wide, so on a wide stage it lies down (`liesDown`) and fills it. On a phone or a portrait tablet it stands up.
- The head is on the left, so the shaft lettering reads the right way up and the part buttons run in the racket's own order.
- The grip has a faint emissive lift, because black on the dark page disappears.
- Every part's description is laid out in one grid cell and only the chosen one is visible, so picking a part never moves the page. The phone headline scales with the width so both names stay on one line, for the same reason.
- Switching rackets keeps the view and the chosen part, to compare like with like. Escape or "Both rackets" goes back (Escape is heard on the window, because clicking the canvas leaves focus on the body, but ignored when focus is in the chat or a menu), and focus returns to the racket you came from.
- Both models load up front, about 6.5 MB together, so opening one is instant.

## Viewer (`src/components/rackets/`)
- `RacketViewer` holds the state; `RacketStage`, `StageTools`, `PartStrip`, `RacketPicker` and `RacketDetails` draw the page. `RacketScene` is the three.js part, loaded in the browser only. `cameraRig.ts` owns OrbitControls and the camera flights. `loadRacket.ts` loads the model and paint.
- Lying down is a quarter roll of the camera, not of the model, eased in with the flight, so the racket still turns about its own length. OrbitControls knows nothing of the roll, so `cameraRig.ts` handles dragging itself in that pose, and re-aims the camera after every update and before a tap is raycast.
- When it lies down, dragging the mouse up or down rolls it. On touch a sideways swipe does, because vertical swipes belong to the page.
- It draws on demand, not every frame, so an idle racket costs nothing.
- A plain wheel scrolls the page; ctrl + wheel (a trackpad pinch) zooms. On touch, `pan-y` keeps vertical swipes for the page, and the zoom buttons cover the rest.
- Taps are raycast by hand on pointer up. R3F's own handlers would raycast 165k triangles on every pointer move.
- The buttons do everything dragging does, for keyboard users. Reduced motion turns off the slow turn and makes camera moves instant.
- Dimension labels are HTML placed over the canvas each frame, so they stay sharp and readable.
- Neutral tone mapping, because the default washes out the Voltric's yellow.
- If the model fails to load, the poster shows instead.

## Models (`scripts/build-racket-models.py`)
- The detailed `.blend` files (1.1M triangles each) live outside this repo. The script thins them to about 165k, joins them into one node per part, and bakes the procedural paint into textures.
- Paint is loaded as separate files: three.js reads images inside a GLB through `blob:` URLs, which the site's `connect-src` blocks.
- Meshes are meshopt-compressed, and the decoder is WebAssembly. The CSP's `script-src` in `next.config.ts` has `'wasm-unsafe-eval'` for it; without that nothing decodes in production. The dev server doesn't show the problem, because it allows `'unsafe-eval'`.
- The strings' red logo is a vertex attribute in Blender; the script turns it into a second material.
