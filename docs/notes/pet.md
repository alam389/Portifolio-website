# Pixel pet code notes

`src/components/pet/README.md` explains the design. This is what to know when changing the code.

## Loading and state
- The pet is decoration: loaded after the page, never on the server. `PawPanel` loads on first open, and `events.ts` is separate from `Pet.tsx`, both to keep sprite code out of the page bundle.
- `Pet` is keyed by species and coat, so a new pick drops in fresh. Per-visit state (`greeted`, `asked`, `inviteQuietUntil`) is module-level so swapping pets doesn't reset it. A pet picked mid-chat takes over the open bubble.
- `preferences.ts`: unknown species or coats are rejected; `?pet=dog&coat=black` overrides the saved choice for demos. If storage is blocked, the choice lasts for the page (`memory`). The snapshot is cached because `useSyncExternalStore` needs a stable value.

## Invites (`Pet.tsx`)
- It notices a cursor lingering within `NEAR_WIDTHS`, a pat (after its happy wiggle), a return after `AWAY_MS`, or `READING_MS` of stillness after scrolling. It then stops and shows a real button that opens the chat.
- Each ignored invite lengthens the quiet period (`INVITE_COOLDOWN_MS` doubles, triples…). None while muted, while the chat is open, or once the chat's been used.
- **Hovering the pet is the exception:** it was the visitor's idea, so it always gets an invite, whatever the cooldown, mute or past use, and doesn't count against the cooldown. It lasts while hovered plus `HOVER_GRACE_MS`, to reach the button. Mouse or pen only: on touch a "hover" is a tap, which pats.
- An invite expires if the pet can't stop within 2s, or if it's picked up or called away. It takes priority over speech.

## Drawing (`Pet.tsx`, `draw.ts`)
- One `fillRect` per pixel on a frame-sized canvas scaled by CSS, so repainting is cheap. `crispScale` picks the nearest scale that lands on whole device pixels (3x at 150% zoom would be 4.5px).
- Bubbles sit over the head, or under the feet when there's no room above, clamped on screen.
- The ball is tiny, so its hit area is padded without moving the sprite. It blinks before vanishing. Bites come from the side the pet is eating on.
- Remarks are at least `REMARK_GAP_MS` apart, after `PERCH_SECONDS` on something, and once per element.

## Engine (`engine.ts`)
- Read the world once per step. Coordinates are viewport pixels; `y` is the feet. `size` is the sprite box in CSS pixels, and `fetching`, `rest`, `clock` and `time` are seconds.
- `FREE` modes can be interrupted for the ball or cursor; `ANTICS` are also cut short to say hi.
- Priorities: food, ball, cursor. `FETCH_PATIENCE` is how long it chases a ball it can't reach; after that the ball fades.
- `leaving` disables clamping until the pet's middle is past the edge. A platform gone or scrolled below the floor puts it on the floor; one scrolled away upward makes it tumble.
- Chasing something too high goes via a platform in between; with no way up it waits underneath. For something lower it drops off the edge nearer the target.
- Jumps aim 12px above the edge so it lands on top and doesn't clip it.
- `eatFrom` keeps progress so an interrupted meal resumes. Food drops onto the pet's own platform so it's always reachable; if the pet is in midair it falls from the top.
- `fresh` means the visitor threw the ball since the dog last returned it. If nobody throws it back, the dog tosses it for itself.
- Cursor: noticed within `SENSE` sprite widths, followed out to 1.5×, forgotten `CURSOR_MEMORY` seconds after it last moved. `attention` is re-decided every few seconds. Once settled beside it, the cursor can drift 1.8× further before the pet gets up. Above `STARTLE_SPEED` nearby, the bunny bolts.
- While `listening` (the chat is open) it stays put and the chat bubble is its only voice. Pats, landings and chat moods play out, then it sits again.
- `remark` returns whether it was said so the caller can retry; `urgent` ones cut in. `ambient` lines hold back until `quietUntil`.
- Reduced motion: no entrance, already asleep on the floor; food appears beside it, and a release sets it down gently.
- Everything species-specific goes in `TRAITS`: `walk` in sprite pixels per second, `jump` in CSS pixels, `ballInterest` and the cursor odds as chances, `lift` in sprite pixels per frame.

## Ball, physics, surfaces
- `Ball` is also the food, bouncing less. `y` is its bottom. Below `SETTLE` it stops bouncing; `ROLL` is the speed factor per second; the window edges bounce it back. `carried` is not simulated or drawn; `held` is frozen and doesn't age.
- `fall` is exact for constant acceleration, so jumps reach their aim.
- `surfaces.ts` measures again only after a scroll, a resize or `REFRESH_MS`, so an idle page costs no layout reads. Returned arrays are never mutated. Scroll is captured so nested containers count. The minimum width is read lazily because the pet's size is known only once measured.
- Surfaces are compared by element identity only, so tests use any object. `Stage` also makes new surface objects on every change, like the real page.
- `gestures.ts`: under `DRAG_PX` of travel is a pat. Throw velocity comes from the last `THROW_WINDOW_MS`. `grab` returning false refuses the pick-up. Touch has no hovering cursor to follow.

## Tests
`Math.random` is pinned: 0.5 spawns the pet at x 476 (centre 500) and keeps it still once down; 0.9 always walks and steps off edges; 0.1 spawns at x 335 beside the shelf and jumps when it can. Some idle moods (stretch, look, shake) can't be interrupted, which is why some tests pin it.

## Speech
Read `souls/<species>.md` before writing a line. The fixed lines never state facts about Anthony. The answer is told in the pet's voice from the assistant's facts; "Telling the answer" in each soul is the brief for it.

## Sound (`voice.ts`)
- The cat meows and the dog barks once when patted, and talk along while an answer types out. Bunnies are nearly silent, so it has no clips and its menu has no sound button.
- Never on load or unprompted: only something the visitor did makes a noise. `sound` in the preferences turns it off, separately from the chatter.
- An answer starts long after the click that asked for it, which Safari won't count as permission to play. `primeVoice` unlocks the audio and loads the clips during the click or send, and `playVoice` or `startTalking` uses it later. One clip at a time.
- `startTalking` makes phrases of two or three quick sounds with a pause after each, at varied pitch, the last one lower, like a sentence ending. It runs from the `answered` mood to `done`, when the text is fully shown, so a short reply gets one sound and a long one a chat. `MAX_SOUNDS` keeps a long answer from becoming a racket.
- `finishTalking` lets the last sound end; `hush` cuts it off, for closing the chat, stopping, an error, switching tabs, changing pet or turning sound off.
- Clips are in `public/sounds/`, trimmed from CC0 recordings on BigSoundBank: 1889, 0494 and 1473 (cat), 2954 (dog).

## Sprites
16 rows of 16 characters, facing right. `.` is transparent; other characters are palette keys, so recolouring never touches frames. Author fills only: the outline is added at load to every transparent pixel touching a filled one (4 neighbours, which keeps corners soft). Uppercase is the behind layer and casts no outline. The outline colour `o` is per theme, and the first coat is the default.

| Sprite | Keys |
|---|---|
| All pets | `o` interior line, `S` far-side legs, `e` eye, `z` closed eye |
| Cat | `b` fur, `s` stripe, `d` belly shade, `w` cream (muzzle, paws, eye shine), `p` nose and inner ear, `k` blush |
| Dog | `b` fur, `h` crown sheen, `d` brows and belly shade, `s` ears, `w` cream (muzzle, chest, paws, tail tip), `c` collar, `y` tag, `n` nose, `p` tongue, `r` ball |
| Bunny | `b` fur, `g` grey points (ear tips, toes, back patch), `d` belly shade, `w` tail and eye shine, `p` nose and inner ear, `k` blush |
| Ball | 6×6, outline drawn in: `r` red, `d` shade, `w` shine |
| Fish (head left) | `b` scales, `w` belly, `t` tail, `e` eye |
| Bone | `w` bone, `s` underside shade |
| Carrot (point left) | `c` carrot, `d` ridges, `g` leaves |

Treats lie on their side with a column of padding so the outline fits. The bunny's `walk` is a hop: ground, push, air, land. `idle` is mostly still with a blink every couple of seconds.
