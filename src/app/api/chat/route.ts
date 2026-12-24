import { NextResponse, after, type NextRequest } from "next/server";
import { ASIDE_SEP, parseRelayed, splitAside } from "@/lib/assistant/aside";
import { parseFollowUps, splitFollowUps } from "@/lib/assistant/followUps";
import { refuseReason, type ChatMessage } from "@/lib/assistant/guard";
import { MAX_MESSAGE } from "@/lib/assistant/limits";
import { loadHistory, modelCallsSince, recordStream, saveChat, type ChatRecord } from "@/lib/assistant/log";
import { streamAnswer } from "@/lib/assistant/openrouter";
import { pageContext } from "@/lib/assistant/page";
import { refusal, systemPrompt } from "@/lib/assistant/prompt";
import { RateLimiter } from "@/lib/assistant/rateLimit";
import { SECTION_IDS, serialize } from "@/lib/assistant/serialize";
import { isPet, soulOf } from "@/lib/assistant/souls";
import { UTM_TOKEN } from "@/lib/assistant/visit";

const ANSWER_MODELS = (
  process.env.ASSISTANT_MODEL ??
  "~deepseek/deepseek-flash-latest"
)
  .split(",")
  .map((m) => m.trim())
  .filter(Boolean);

const HOURLY_CAP = 120;
const DAILY_CAP = 500;
const HOUR_MS = 60 * 60_000;

const sections = serialize();
const limiter = new RateLimiter();

export async function POST(req: NextRequest) {
  const started = Date.now();
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) return NextResponse.json({ error: "The assistant is offline right now." }, { status: 503 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  if (!limiter.take(ip)) {
    return NextResponse.json(
      { error: "That's a lot of questions. Give me a minute and try again." },
      { status: 429 },
    );
  }

  const body: unknown = await req.json().catch(() => null);
  const question = parse(body);
  if (!question) {
    return NextResponse.json(
      { error: `Send a question of up to ${MAX_MESSAGE} characters.` },
      { status: 400 },
    );
  }
  const where = visit(body);
  const page = pageContext(where.page);

  const now = Date.now();
  const [history, lastHour, lastDay] = await Promise.all([
    loadHistory(where.conversation_id),
    modelCallsSince(new Date(now - HOUR_MS)),
    modelCallsSince(new Date(now - 24 * HOUR_MS)),
  ]);
  if ((lastHour ?? 0) >= HOURLY_CAP || (lastDay ?? 0) >= DAILY_CAP) {
    console.warn("[assistant] spend cap reached", { lastHour, lastDay });
    return NextResponse.json(
      { error: "The assistant is taking a break. Try again later, or email Anthony." },
      { status: 503 },
    );
  }
  const messages: ChatMessage[] = [...history, { role: "user", content: question }];

  const rawPet = (body as { pet?: unknown } | null)?.pet;
  const pet = isPet(rawPet) ? rawPet : null;
  const soul = pet && soulOf(pet);
  const relay = pet && soul ? { pet, soul } : undefined;
  const prefix = pet ? ASIDE_SEP : "";

  const base = { ...where, pet, question };
  const save = (record: Omit<ChatRecord, keyof typeof base | "duration_ms">) =>
    after(() => saveChat({ ...base, ...record, duration_ms: Date.now() - started }));

  const refused = refuseReason(question);
  if (refused) {
    const reply = refusal(refused);
    save({ answer: reply, outcome: "refused", refused_reason: refused });
    return text(prefix + reply);
  }

  const sent = { sections: [...SECTION_IDS], model: ANSWER_MODELS[0] };
  try {
    const answer = await streamAnswer({
      key,
      models: ANSWER_MODELS,
      system: systemPrompt([...SECTION_IDS], sections, { page, relay }),
      messages,
      signal: req.signal,
      onModel: (model) => (sent.model = model),
    });
    const relayed = relay
      ? answer.pipeThrough(splitAside())
      : prefix
        ? answer.pipeThrough(prepend(prefix))
        : answer;
    const { stream, finished } = recordStream(relayed.pipeThrough(splitFollowUps(question)), req.signal);
    after(async () => {
      const { text, complete } = await finished;
      const { answer: said } = parseFollowUps(text);
      const { aside, answer } = prefix ? parseRelayed(said) : { aside: null, answer: said };
      await saveChat({
        ...base,
        ...sent,
        answer,
        aside,
        outcome: complete ? "answered" : "stopped",
        duration_ms: Date.now() - started,
      });
    });
    return new Response(stream, { headers: textHeaders });
  } catch (err) {
    console.error("[assistant] answer failed", err);
    save({ ...sent, answer: null, outcome: "failed" });
    return NextResponse.json({ error: "Something went wrong. Try again in a moment." }, { status: 502 });
  }
}

function visit(body: unknown): Pick<ChatRecord, "conversation_id" | "page" | "referrer" | "utm_source"> {
  const { conversationId, page, referrer, utmSource } = (body ?? {}) as Record<string, unknown>;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  const domain = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
  return {
    conversation_id: typeof conversationId === "string" && uuid.test(conversationId) ? conversationId : crypto.randomUUID(),
    page: typeof page === "string" && page.startsWith("/") ? page.slice(0, 200) : null,
    referrer: typeof referrer === "string" && referrer.length <= 100 && domain.test(referrer) ? referrer : null,
    utm_source: typeof utmSource === "string" && UTM_TOKEN.test(utmSource) ? utmSource : null,
  };
}

function parse(body: unknown): string | null {
  const raw = (body as { question?: unknown } | null)?.question;
  if (typeof raw !== "string") return null;
  const question = raw.trim();
  return question && question.length <= MAX_MESSAGE ? question : null;
}

function prepend(text: string): TransformStream<Uint8Array, Uint8Array> {
  return new TransformStream({
    start(out) {
      out.enqueue(new TextEncoder().encode(text));
    },
  });
}

const textHeaders = { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" };

function text(body: string) {
  return new Response(body, { headers: textHeaders });
}
