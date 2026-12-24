# Site notes

## Layout and theme
- `layout.tsx`: `<html>` has `suppressHydrationWarning` because the theme script sets `data-theme` before React hydrates. The font variables go on `<html>` because Tailwind's `@theme` tokens are declared on `:root` and reference them.
- Fraunces is loaded as a variable font so its SOFT axis works; SOFT rounds the terminals so headings read warm, not bookish.
- `theme.ts` is shared by the sidebar (client) and the root layout (server), so it must not become a `"use client"` module: the layout needs the real values.
- `themeInitScript` runs in `<head>` before first paint so the wrong theme never flashes. A saved choice wins, then the OS setting. Without JS the page stays dark, the `:root` default.
- Theme toggle: the theme is only known on the client, so both icons render and CSS shows the right one, keeping server and client markup identical. If storage is blocked it still switches, it just isn't remembered.

## globals.css
- `--surface` is for floating panels (sidebar, tooltips).
- `--muted` is a solid colour, not an alpha of `--foreground`, so small text keeps AA contrast: 5.7:1 dark, 5.1:1 light.
- The `light:` variant is for the few spots tokens can't cover, such as shadows.
- The `html.lenis` rules are required by Lenis so native smooth scroll doesn't fight it.
- Heading fonts sit in the base layer so a font utility (`font-mono` on a label) still wins.
- `pac-chomp` is Pac-Man's mouth on the contribution graph.

## Sidebar
- lucide v1 dropped brand marks, so the GitHub and LinkedIn icons are inline SVG. Socials come from `profile.ts`; unknown labels get a plain link icon.
- A section stays highlighted on its subpages; Home only matches `/` exactly.
- Desktop is a floating rail centred on the left edge; mobile is a fixed bottom bar.

## Scrolling
- Lenis turns off native smooth scrolling, so `window.scrollTo` would jump: use `scrollToY()`. Under reduced motion Lenis isn't running and the page jumps, which is what that reader wants.
- `lerp` is the fraction of the remaining distance covered per frame (lower is softer). `wheelMultiplier` below 1 makes the wheel slower than native.
- `JumpLinks`: plain `#hash` links that work without JS; with JS they glide through Lenis, which otherwise leaves native anchors as instant jumps. `OFFSET` is the room left above the section.
- `PhotoCarousel` uses native scroll-snap. `data-lenis-prevent-horizontal` stops Lenis turning sideways trackpad swipes into page scroll. Its `label` names it for screen readers.

## Projects
- `/projects/[id]` exists only for projects with an `architecture`. The diagram and its decisions are one chapter: how one part of the project works.
- `ProjectList`: tag counts list only tags in use, most common first, ties in `projects.ts` order. The filter lives in `?tag=` so a view can be linked; unknown values mean All, and clicking the active tag clears it.
- Descriptions clamp to three lines. `LONG_DESCRIPTION` is only a first guess for the server render; a ResizeObserver then measures whether the clamp cut anything. It measures only while clamped, because open text is never cut but the toggle must stay so it can be closed.
- Cards with no screenshot get a blank panel the same size, and the meta line is pinned to the bottom, so grid rows line up.
- `ArchitectureDiagram`: hovering waits `HOVER_DELAY_MS` before switching steps, so a pointer crossing other steps on its way to the panel doesn't swap the text. The reason shows in a panel below on wide screens and right under the step on phones, where the panel would be off-screen. Arrow keys, Home and End move between steps, and focusing one selects it.
- `DecisionLog` uses `<details>` so titles scan in seconds and the reasoning is a click away.

## GitHub contributions
- The front is padded so the first column starts on Sunday, like GitHub's graph. Level 0 is neutral so it works on both themes; the rest are GitHub's greens.
- Pac-Man hops to the cheapest remaining active cell (nearest, with a penalty for doubling back), by whichever L-shaped route crosses the most uneaten cells. Speed is in cells per second; `PAUSE` is the seconds the board stays eaten before refilling.

## Interests
- Drafts show in dev only. Sections with nothing live drop out of the overview, and only non-draft papers with a summary get a page.
- `sections.ts` composes it. To add a section: an entry there plus a page at `src/app/interests/<id>/`. `layout` is `index` (text rows, for reading lists) or `gallery` (photo tiles, for hobbies). Array order in `previews` is curation.
- `pickPreviews` takes turns across subsections, so a preview shows the range (a paper, a book, a podcast) and not three of one kind. `pickGallery` does the same but puts entries with a photo first, so a row fills with pictures before blank tiles.
- A lone section previews 5 entries rather than 3, so the overview isn't just a doorway.
- Jump links appear only at 3+ subsections; two short ones are a glance apart.
- `ArrowTitle`: → is a page here, ↗ is off-site. The arrow is glued to the last word so it never wraps alone. `paperHref` prefers the paper's summary page.
- `MetaList` is plain text on purpose: pills on this site are links.
- Spotify embeds use `theme=0`, its dark-gray variant, the closest it gets to the site's grayscale.
- `byCity` keeps cities in the order they first appear in the data.
- Gallery tiles become a swipeable row on phones instead of shrinking to thumbnails.

## Resume
- The PDF is in a private bucket. `/api/resume` signs a short-lived URL with the secret key, so neither the key nor the file's location reaches the browser. Downloads redirect to it; `?view` streams it from this origin so `/resume` can put it in an iframe.
- Mobile browsers often can't render inline PDFs; the buttons above the frame cover that.
- `ResumeLink`'s `from` picks the back link on `/resume` (`BACK`); anything unknown goes to About.

## Other
- The 404 is Null Island (0°, 0°), where bad coordinates end up on a map. It fits the globe, and a broken link really does land nowhere.
- `/pet-lab` imports the lab after its production check, so the lab stays out of that route's production code.
