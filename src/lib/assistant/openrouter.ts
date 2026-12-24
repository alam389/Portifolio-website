import type { ChatMessage, DecisionRequest, DecisionResponse } from "./route";

const BASE = "https://openrouter.ai/api/v1";

const DECIDE_TIMEOUT_MS = 3000;

function headers(key: string) {
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "X-Title": "Anthony Lam portfolio assistant",
  };
}

export async function decide(body: DecisionRequest, key: string): Promise<DecisionResponse> {
  const res = await fetch(`${BASE}/systemone`, {
    method: "POST",
    headers: headers(key),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(DECIDE_TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Jev ${res.status}: ${await res.text()}`);
  return (await res.json()) as DecisionResponse;
}

export async function streamAnswer(opts: {
  key: string;
  model: string;
  system: string;
  messages: ChatMessage[];
  signal: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(opts.key),
    body: JSON.stringify({
      model: opts.model,
      stream: true,
      max_tokens: 1024,
      reasoning: { effort: "low", exclude: true },
      messages: [{ role: "system", content: opts.system }, ...opts.messages],
    }),
    signal: opts.signal,
    cache: "no-store",
  });
  if (!res.ok || !res.body) throw new Error(`Answer model ${res.status}: ${await res.text()}`);
  return res.body.pipeThrough(sseToText());
}

export function sseToText(): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";

  const handle = (line: string, out: TransformStreamDefaultController<Uint8Array>) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    const event = JSON.parse(data) as {
      error?: { message?: string };
      choices?: { delta?: { content?: string } }[];
    };
    if (event.error) throw new Error(event.error.message ?? "Stream error");
    const text = event.choices?.[0]?.delta?.content;
    if (text) out.enqueue(encoder.encode(text));
  };

  return new TransformStream({
    transform(chunk, out) {
      buffer += decoder.decode(chunk, { stream: true });
      const parts = buffer.split("\n");
      buffer = parts.pop() ?? "";
      for (const line of parts) handle(line.trim(), out);
    },
    flush(out) {
      handle((buffer + decoder.decode()).trim(), out);
    },
  });
}
