# Content notes (`src/data`)

## Keep in sync
- `profile.selectedWork` restates highlights in `experiences.ts`: update both when a number changes.
- `profile.now` restates the summary: update both.
- The portfolio project's `architecture` and `decisions` restate `docs/ai-assistant.md` or the assistant's code. The ASL project's restate its own description and story.
- `site.ts` is about the site itself, not Anthony.

## Order and drafts
- `journey.ts`: array order is the journey's order, for both the cards and the globe. Dates are display only. Career and education come from the resume; travel stops are mocks until replaced.
- `draft` marks placeholder or unverified entries, with a note on what's missing. Interests drafts show in dev and never ship. Journey drafts show a "Draft" badge. The assistant never sees any draft, in dev or production.
- In every list with a `date`, it's a display string such as "Oct 2026"; position sets the order.

## Media
- Photos are in the public Supabase `media` bucket; upload or replace with `scripts/upload-media.mjs` and reference as `media("journey/banff.webp")`. Paths under `public/` also work. The project URL isn't a secret, so it's a constant and not an env var the deploy has to carry.
- `Photo.width`/`height` are the intrinsic pixels, to reserve space; project card images default to 1400×711.
- Dish photos go in `public/interests/cooking/`. A dish without one gets a name-only card.

## Fields
**Profile:** `githubUser` feeds the contribution graph. `availability` is one factual line for recruiters ("Open to new-grad roles from May 2027"), hidden when unset. `selectedWork` is the strongest results for a quick scan: `context` is where and when, `outcome` one sentence with the measurable result, `href` an internal link such as `/experience#kiyoko`. Awards show under the school on Experience; `issuer` is a course and instructor, for example.

**Experience:** `details` are longer first-person accounts, as if Anthony were talking, read by the assistant and not rendered yet. `subroles` are roles held under this one, such as client projects.

**Project:**
- `image` is the card's screenshot; `video` takes its place. A video's `label` is its accessible name.
- `story` is the longer first-person version, rendered on the project page if it has one and read by the assistant.
- `architecture` gives the project a page at `/projects/[id]`. `title` and `summary` are for when the diagram covers one part of the project. `assistant: true` ends the chapter with an "Ask my assistant" button.
- Each step has a `label`, a short `detail`, `why` it's built that way, and `instead`: what was tried first and why it lost.
- `decisions` are architecture decision records: `context` is the constraint that forced a choice, `consequences` what follows, good and bad, `alternatives` why the others lost.

**Journey stop:** `logo` is a dark mark on transparent. The first photo leads. `embed` is an embeddable post URL. `remote` means it's pinned where Anthony was, not where the company is. `now` ends the journey.

**Papers:** `summary` is the paper's own claims in plain language, never Anthony's opinion, and gives it a page at `/interests/ai/papers/[id]`. `limitations` are the ones the authors raise. `takeaway` is Anthony's own one or two lines. Omit `venue` for preprints.

**Podcasts:** a whole show, or one episode (`episode` and `date`) when the takeaway is about something specific that was said. `embed` shows Spotify's player and needs an open.spotify.com `url`. `about` is what the show covers; `takeaway` is how Anthony uses it.

**Restaurants** are grouped by city; `order` is what he gets there. **Activities:** `facts` are short chips ("Doubles"), `prs` personal records, `href` a page of its own.

**Rackets (`rackets.ts`):** `meshes` are node names in `model.glb`. `dimensions` are in millimetres from the butt (y) and the centre line (x), and a test checks each label against its line. `modelNote` says what the 3D model estimates; keep it honest when the model changes. `surfaceMaps` is true when the paint's shine varies and the export wrote `*-surface.webp`. The assistant reads the specs too.

**Assistant (`assistant.ts`):** only what the assistant needs that the site doesn't show.
- `facts` are common visitor questions. The answers are Anthony's to write, in first person; the assistant may rephrase but not add to them.
- `starters` and `pageStarters` must be answerable from `src/data`. `pageStarters` is keyed by path and also covers pages underneath that have none.
- `privacyNote` must say chats are saved, because they are.
- `voice` is how it talks ("Short answers, no buzzwords"); `offLimits` are topics it declines, such as salary.
