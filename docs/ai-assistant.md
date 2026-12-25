# AI assistant — plan

A chat on the portfolio where visitors ask Anthony's AI assistant about him. It speaks as itself, talks about him in the third person, and answers only from `src/data`. Agreed 2026-10-12; supersedes the shelved hybrid design in `DESIGN.md`.

Renamed 2026-10-14: it started as an "AI twin" that answered as Anthony in the first person. It's now an assistant that talks about him, because the pet relaying it is an animal and the model isn't Anthony, and first-person answers read as his own words. Code, files and copy say "assistant"; the Supabase table and view keep their original names (`twin_chats`, `twin_sessions`) so the deployed site keeps working.

Status: **built, waiting on `OPENROUTER_API_KEY`.** Serializer, guard, `/api/chat` and the widget (`src/components/assistant/`) are in; `assistant.ts` answers are still drafts.

## Architecture

Code turns away the obvious junk, then one text model answers with all of the site's data in its prompt.

```
visitor question
  → 1. Guard (code, `src/lib/assistant/guard.ts`)
       no letters or digits ("???", emoji only) → "didn't catch that"
       classic injection phrasings              → "I can only answer questions about Anthony"
       either way: canned reply, no model call
  → 2. Answer (text model, streamed) as the assistant, about Anthony, from all of src/data (~12k tokens)
       the prompt turns down off-topic questions and subtler injection attempts
```

- **Answer models:** free OpenRouter models tried in order, set with `ASSISTANT_MODEL` (comma-separated).
- **Removed 2026-12-24: the Jev guard and router.** One call to Jev (`typesafe/jev-1.13`, a decision model on OpenRouter) used to score on-topic, injection and gibberish, and pick which sections to send. Anthony took it out for now as not needed. Cost of that: every answer carries all of `src/data`, and off-topic questions now use a model call. To bring it back, see `src/lib/assistant/route.ts` and `decide()` in `openrouter.ts` at commit `731cbbc`.

## Security

- **History lives on the server.** The browser sends only `question`; the route rebuilds the last 6 answered turns from `twin_chats` by `conversation_id`, so a visitor can't forge the assistant's past replies to jailbreak it.
- **Spend:** per-IP in-memory limiter (8/min, 60/day; per instance) + a global cap counted in the database (120 model calls/hour, 500/day) + the credit limit on the OpenRouter key (set in the OpenRouter dashboard).
- **Guard:** the code checks only catch the obvious; the answer prompt is the main defence.
- **Supabase:** `twin_chats` has RLS on, no policies, and no grants to `anon`/`authenticated`; `twin_sessions` is security-invoker with grants revoked.
- **Headers** (`next.config.ts`): CSP on pages (scripts self + inline, embeds limited to Spotify/LinkedIn, media from the Supabase bucket), `X-Frame-Options: SAMEORIGIN`, `nosniff`, Referrer-Policy, Permissions-Policy.

## The pet's voice

When the pet relays the chat, the request carries `pet`, and the prompt gets that pet's soul (`src/components/pet/souls/<pet>.md`). The pet tells the whole answer in its own voice. The risk is a pet that bends facts, so the voice may change the wording only. With the pet off, the assistant speaks plainly. The pet also meows or barks along while an answer types out (`docs/notes/pet.md`, Sound).

Changed 2026-12-24. Before, the pet wrote only a one-line aside above an answer in the assistant's voice. Every reply then had the same three parts (reaction, paragraph, sign-off), which sounded like a script, so the aside is gone.

## How it converses

Added 2026-12-24, from conversation analysis: people answer the question asked and wait to be asked for more, a turn's type sets its reply (a greeting gets a greeting, "nice" gets a few words), confusion gets a simpler version, and each turn builds on the last instead of starting over. Language models do much less of that than people ([Grounding Gaps in Language Model Generations](https://arxiv.org/abs/2311.09144)). The rules are `talk` and `turnNote` in `prompt.ts`; each soul has a sample chat, set on a made-up baker's site because the model copied lines and opinions from samples about Anthony.

## Follow-up questions

Added 2026-12-24, so an answer isn't a dead end. After its answer the model writes `+++` and three questions the visitor might ask next; `splitFollowUps` (`src/lib/assistant/followUps.ts`) separates them while streaming and drops anything that isn't a short question. The response body is `answer US questions`, and the chat shows the questions as buttons once the answer is fully revealed. The prompt only allows questions the facts can answer. If there are none (a refusal, or the model skipped them), or the visitor has moved to another page, the page's starters show instead. They aren't saved: `twin_chats.answer` stays the answer alone.

## Knowing the page

Added 2026-12-24. The request already carried `page`; now `pageContext` (`src/lib/assistant/page.ts`) looks it up and passes a label to the answer prompt, so "how does this work?" means the page being viewed. The raw path never reaches the model: unknown paths are dropped. On a project or paper page that item's facts are always in the prompt; for papers that means the full summary, which the interests section leaves out. Starters per page live in `assistant.pageStarters`; pages without their own use their parent's, then the general ones.

## Data the assistant reads

All from `@/data`, the same modules the site renders, so the site and the assistant never disagree.

| Source | What |
|---|---|
| `profile`, `experiences`, `projects`, `journey`, `interests` | Everything the site shows |
| `Experience.details` | First-person accounts of the work in a role (McGregor-Allsop done) |
| `Project.story` | First-person story of a project (ASL, Intern Compass, WoWie, Pony AI, Portfolio done) |
| `assistant.ts` | Assistant-only facts: `facts` (Q&A the site doesn't cover), `voice`, `offLimits` |

`details` and `story` aren't rendered on the site yet; only the assistant reads them.

Rules for the serializer and prompt:
- **Drop drafts.** Entries with `draft` (in `assistant.ts`, `interests.ts`) must never reach the model in production, same as `live()` on the site.
- **Prefer depth.** Use `story` / `details` over the short card `description` / `highlights` when both exist.
- **No fabrication.** Answer only from the included text; otherwise say "I don't know" and point to email. Decline `offLimits` topics.
- **Voice.** The assistant speaks as itself, or as the pet when one is relaying, and calls him Anthony or he, never I. `story`, `details` and `facts` are written in Anthony's first person; the prompt tells it to retell them about him. Conversational, no em dashes.

## Build order

1. `src/lib/assistant/` — serialize each `@/data` section to plain text (drafts dropped); unit-test it.
2. `/api/chat` route — code guard, streamed answer. Rate limit and a max message length.
3. Chat UI.
4. ~~Log conversations to Supabase~~ Done 2026-10-13: table `twin_chats` (project `portfolio`), one row per exchange: question, answer, outcome (answered/refused/stopped/failed), refusal reason, sections sent, model, duration, page, a random `conversation_id` per tab session (sessionStorage, survives reloads), and the traffic source: `referrer` (domain only) and `utm_source`, read once on landing. No IPs. View `twin_sessions` groups rows by session (turns, outcomes, pages, questions in order, avg response time, source). RLS on with no policies, so only the server's secret key reads or writes. Saved after the response via `after()` (`src/lib/assistant/log.ts`). Kept indefinitely. The chat shows `assistant.privacyNote` under the question box.

## Open decisions

- [x] Floating widget on every page (chosen 2026-10-13). Entry: with the pet on there's no button; hovering the pet always pops up "ask me anything about Anthony" (a tooltip-style invite, no cooldown); otherwise the pet notices the visitor (cursor lingering near it, a pat, returning to the tab, pausing to read) and stops with a clickable invite; cooldown grows each time one's ignored, none once the chat's been used (`Pet.tsx`, lines in `speech.ts`), and the paw menu has an "Ask about Anthony" row. With the pet off, a corner button. With the pet on, the pet sits down where it is and relays answers in a speech bubble anchored to it (`src/components/assistant/PetBubble.tsx`, placed each frame by `Pet.tsx`; engine `summon`/`dismiss`/`react`); with it off, a plain panel opens (`ChatPanel.tsx`; full-screen on mobile)
- [x] Rate limiting: in-memory to start (8/min, 60/day per IP); Upstash if abuse shows up
- [x] Answer model: free GLM, falling back to free Nemotron and Gemma when it's overloaded (was `deepseek/deepseek-v4.1-flash`, before that Haiku 5.5), overridable with `ASSISTANT_MODEL` (was `TWIN_MODEL`)
- [ ] `OPENROUTER_API_KEY` in `.env` (Anthony adds it)
- [ ] Fill `assistant.ts`: real answers for the five draft questions, plus `voice` and `offLimits`
- [ ] Pony AI: rename to "Ask Pony" (charter name; "Pony.ai" is an existing company)?
- [ ] McGregor-Allsop HCM savings: $6,000 (current resume, in use) or $8,000?
- [ ] WoWie card description says two teammates coded; the story says two non-coders. Reconcile.
