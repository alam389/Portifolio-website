# AI assistant code notes

`docs/ai-assistant.md` has the design and decisions. This is what to know when changing the code.

## Response format
The body is plain text: `answer US question\nquestion…`, where US is `FOLLOW_SEP` (`\u001f`).
- The model writes the answer, `+++`, questions. `splitFollowUps` converts that while streaming.
- There's one format with or without a pet. Until 2026-12-24 a pet's reply opened with a separate reaction line (the "aside"); older rows in `twin_chats` still have it.
- `splitFollowUps` holds back a chunk's end while it could still become the delimiter (`MAYBE_DELIMITER`). `BARE_DELIMITER` is the model stopping right after it. The model sometimes leaves `+++` on the end of the answer's last line, so only whitespace has to come before it.
- `sseToText` keeps `choices[0].delta.content`, ignores comments (OpenRouter's keep-alives) and `[DONE]`, and errors on an in-band `error` event.

## Client-safe files
`limits.ts`, `followUps.ts` and `starters.ts` are used by both the route and the widget: never import `src/data` or server code there. `startersFor` takes the starters as arguments for that reason. `souls.ts` is server only; `next.config.ts` traces the soul files into the `/api/chat` deployment.

## Conversation (`prompt.ts`)
- `talk` is the turn-taking rules: what the visitor just did (asked, reacted, got lost, said thanks) decides the kind and size of the reply. Test changes on whole chats, since single questions hide the repetition.
- `turnNote` goes after the newest message. History doesn't show the `+++` part, so without a reminder the model copies its past replies and stops writing follow-ups, and it repeats their shape. It also repeats the facts rule, because short casual replies tempt the model to fill in color ("from scratch") the site never claims.

## Guard (`guard.ts`)
There is no router: every section goes in the prompt, and one model answers. `refuseReason` only catches the obvious in code, before any model call; the answer prompt handles off-topic questions and anything subtler.
- `obviouslyNonsense`: no letters or digits in any script ("???", emoji only).
- `looksLikeInjection`: the classic "ignore your instructions" and "reveal your prompt" phrasings. Keep it narrow, since it refuses outright and visitors may ask real questions about prompts or instructions.

## Page context (`page.ts`)
The path comes from the browser, so it's only used to look a page up; what reaches the model is written there or comes from `src/data`. `detail` is the facts about the one thing the page shows, and `section` is the section that already includes them, so `systemPrompt` doesn't send them twice. Papers have no `section` because the interests section only has the overview.

## Facts (`serialize.ts`)
Drafts never reach the model, even in dev, so it says it doesn't know instead of repeating a placeholder. First-person accounts are preferred over highlights. `src/data` is static, so the route serializes once per server instance.

## Limits
- `rateLimit.ts` is in memory, per server instance: a speed bump on serverless, not a hard cap. Move to Upstash if abuse shows up in the bill. Denied hits aren't recorded.
- `HOURLY_CAP` and `DAILY_CAP` are counted in the database, so all instances share them. If they can't be counted, chat isn't blocked. The real backstop is the credit limit on the OpenRouter key.
- Env: `OPENROUTER_API_KEY` is required; `ASSISTANT_MODEL` overrides the models, comma-separated and in order. `reasoning` is low and excluded: a chat reply doesn't need it.

## Models and fallback
- The route sends OpenRouter a `models` list. If one is rate-limited or down, OpenRouter tries the next. Free models share an upstream pool that is often overloaded ("temporarily rate-limited upstream"), so one alone isn't reliable.
- Tested 2026-12-24 with the real prompt: `nemotron-3.5-super-vl:free` answered well but took 14 to 17s to start. GLM and Gemma were rate-limited, `nemotron-3-ultra` returned 404, and `nemotron-3.5-lightning` timed out. A model being listed as free doesn't mean it works.
- **Keep every entry `:free` unless you mean to pay:** falling back to a paid model is billed at its price.
- `onModel` reports which model answered, and that's what `twin_chats.model` stores.

## Saving (`log.ts`, `visit.ts`)
- `twin_chats` is the log, the assistant's memory and the spend meter. The browser sends only the new question; history is read back from the table, so a visitor can't forge past replies.
- Refusals and failures are left out of history. Refusals aren't counted as model calls.
- Reads are on the request path, so they give up after `READ_TIMEOUT_MS` and carry on. Saving never breaks a chat, and nothing is saved without the Supabase env vars.
- `content-range` looks like `0-41/42`, or `*/0` for none.
- `recordStream` settles once: complete, or not if the visitor left or stopped it.
- No IPs. `referrer` is a domain only, null for direct visits or this site. Malformed visit fields are dropped (or get a fresh ID) instead of failing the chat. The server checks `utm_source` against the same `UTM_TOKEN`.
- The session ID lives in sessionStorage: it survives reloads and ends with the tab. If storage is blocked, each page load is its own session.
- `visitSource` must be called on mount: client-side navigation drops the landing page's query string.

## Chat UI
- `AssistantChat` is mounted from `layout.tsx` so the conversation survives navigation, and it owns `useAssistantChat` so switching between bubble and panel keeps it. With the pet on there's no launcher: the pet is the way in.
- **Order matters in `show`:** the bubble exists only after the open render commits, so it uses `flushSync`, then focuses and summons the pet. On close, focus returns to whatever opened it; the launcher re-mounts as a new element, so it's focused by ref.
- `show` is reached through a ref because window events (the pet's invite, the paw menu) call it from outside React.
- Following a link in a reply closes the chat on mobile, where it covers the page.
- `suggest`: starters first, then the answer's follow-ups; starters again if it had none or the visitor changed page; nothing while an answer is coming or after an error. Picking one removes the buttons, so focus moves to the input.
- `PetBubble` shows only the newest exchange, like a speech bubble; the server still has the full history. `Pet.tsx` finds it by `data-assistant-bubble` and sets its position, `data-side` and `--tail-x` every frame; until then it waits in the corner.
- The pet's fixed lines are picked in the event handler, so renders stay pure.
- `useAssistantChat`: `pending` lasts until the whole answer is on screen, so Stop and `aria-busy` cover the reveal. Stopped on purpose: keep what's shown and say nothing. Broken off: show everything that arrived, then the error. Only `ChatError` messages are safe to show. `error` messages are never saved.
- `Pacer` reveals about 240 words a minute, average silent reading pace. The first word is immediate, a word that may still be arriving is held, and time spent waiting on the network isn't banked for a burst. Reduced motion shows everything at once.
- In `parts.tsx`, `TOKEN` won't match a path after a word or slash, so "and/or" stays text.
