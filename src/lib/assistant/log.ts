import type { ChatMessage } from "./guard";

const HISTORY_TURNS = 6;
const MAX_PAST_ANSWER = 4000;
const READ_TIMEOUT_MS = 1500;

export interface ChatRecord {
  conversation_id: string;
  page: string | null;
  referrer: string | null;
  utm_source: string | null;
  pet: string | null;
  question: string;
  aside?: string | null;
  answer: string | null;
  outcome: "answered" | "refused" | "stopped" | "failed";
  refused_reason?: string | null;
  sections?: string[] | null;
  fallback?: boolean;
  model?: string | null;
  duration_ms: number;
}

function supabase() {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!base || !key) return null;
  return { url: `${base}/rest/v1/twin_chats`, headers: { Authorization: `Bearer ${key}`, apikey: key } };
}

export interface PastTurn {
  question: string;
  answer: string | null;
  outcome: ChatRecord["outcome"];
}

export function historyFrom(rows: PastTurn[]): ChatMessage[] {
  return rows
    .filter((r) => (r.outcome === "answered" || r.outcome === "stopped") && r.answer?.trim())
    .flatMap((r): ChatMessage[] => [
      { role: "user", content: r.question },
      { role: "assistant", content: r.answer!.trim().slice(0, MAX_PAST_ANSWER) },
    ]);
}

export async function loadHistory(conversationId: string): Promise<ChatMessage[]> {
  const db = supabase();
  if (!db) return [];
  const query = new URLSearchParams({
    select: "question,answer,outcome",
    conversation_id: `eq.${conversationId}`,
    order: "created_at.desc",
    limit: String(HISTORY_TURNS),
  });
  try {
    const res = await fetch(`${db.url}?${query}`, {
      headers: db.headers,
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
    return historyFrom(((await res.json()) as PastTurn[]).reverse());
  } catch (err) {
    console.error("[assistant] history unavailable", err);
    return [];
  }
}

export async function modelCallsSince(since: Date): Promise<number | null> {
  const db = supabase();
  if (!db) return null;
  const query = new URLSearchParams({
    select: "id",
    created_at: `gte.${since.toISOString()}`,
    outcome: "in.(answered,stopped,failed)",
  });
  try {
    const res = await fetch(`${db.url}?${query}`, {
      method: "HEAD",
      headers: { ...db.headers, Prefer: "count=exact" },
      signal: AbortSignal.timeout(READ_TIMEOUT_MS),
      cache: "no-store",
    });
    const total = res.headers.get("content-range")?.split("/")[1];
    if (!res.ok || total === undefined || !/^\d+$/.test(total)) throw new Error(`count ${res.status}`);
    return Number(total);
  } catch (err) {
    console.error("[assistant] spend count unavailable", err);
    return null;
  }
}

export async function saveChat(record: ChatRecord): Promise<void> {
  const db = supabase();
  if (!db) return;
  try {
    const res = await fetch(db.url, {
      method: "POST",
      headers: { ...db.headers, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(record),
      cache: "no-store",
    });
    if (!res.ok) console.error("[assistant] save failed", res.status, await res.text());
  } catch (err) {
    console.error("[assistant] save failed", err);
  }
}

export function recordStream(
  stream: ReadableStream<Uint8Array>,
  signal: AbortSignal,
): { stream: ReadableStream<Uint8Array>; finished: Promise<{ text: string; complete: boolean }> } {
  const decoder = new TextDecoder();
  let text = "";
  let settle: (r: { text: string; complete: boolean }) => void = () => {};
  const finished = new Promise<{ text: string; complete: boolean }>((resolve) => {
    let done = false;
    settle = (r) => {
      if (done) return;
      done = true;
      resolve(r);
    };
  });
  signal.addEventListener("abort", () => settle({ text, complete: false }), { once: true });
  const copy = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, out) {
      text += decoder.decode(chunk, { stream: true });
      out.enqueue(chunk);
    },
    flush() {
      text += decoder.decode();
      settle({ text, complete: true });
    },
  });
  return { stream: stream.pipeThrough(copy), finished };
}
