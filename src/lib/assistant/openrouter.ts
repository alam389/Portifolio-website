import type { ChatMessage } from "./guard";

const BASE = "https://openrouter.ai/api/v1";

function headers(key: string) {
  return {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    "X-Title": "Anthony Lam portfolio assistant",
  };
}

export async function streamAnswer(opts: {
  key: string;
  models: string[];
  system: string;
  messages: ChatMessage[];
  note?: string;
  signal: AbortSignal;
  onModel?: (model: string) => void;
}): Promise<ReadableStream<Uint8Array>> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: headers(opts.key),
    body: JSON.stringify({
      models: opts.models,
      stream: true,
      max_tokens: 1024,
      reasoning: { effort: "low", exclude: true },
      messages: [
        { role: "system", content: opts.system },
        ...opts.messages,
        ...(opts.note ? [{ role: "system", content: opts.note }] : []),
      ],
    }),
    signal: opts.signal,
    cache: "no-store",
  });
  if (!res.ok || !res.body) throw new Error(`Answer model ${res.status}: ${await res.text()}`);
  return res.body.pipeThrough(sseToText(opts.onModel));
}

export function sseToText(onModel?: (model: string) => void): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let served = "";

  const handle = (line: string, out: TransformStreamDefaultController<Uint8Array>) => {
    if (!line.startsWith("data:")) return;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") return;
    const event = JSON.parse(data) as {
      model?: string;
      error?: { message?: string };
      choices?: { delta?: { content?: string } }[];
    };
    if (event.error) throw new Error(event.error.message ?? "Stream error");
    if (event.model && event.model !== served) onModel?.((served = event.model));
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
