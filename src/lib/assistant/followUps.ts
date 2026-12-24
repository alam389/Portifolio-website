export const FOLLOW_SEP = "\u001f";

export const MAX_FOLLOW_UPS = 3;
const MAX_LENGTH = 80;

const DELIMITER = /\s*\n[ \t]*\+{3,}[ \t]*\n/;
const MAYBE_DELIMITER = /\s*\n[\s+]*$/;
const BARE_DELIMITER = /\s*\n[ \t]*\+{3,}\s*$/;

const normal = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function cleanFollowUps(raw: string, asked = ""): string[] {
  const seen = new Set([normal(asked)]);
  const out: string[] = [];
  for (const row of raw.split("\n")) {
    const text = row
      .trim()
      .replace(/^(?:[-*•]|\d+[.)])\s+/, "")
      .replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
      .trim();
    if (!text.endsWith("?") || text.length > MAX_LENGTH || /https?:|www\.|@|[<>]/i.test(text)) continue;
    const key = normal(text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(text);
    if (out.length === MAX_FOLLOW_UPS) break;
  }
  return out;
}

export function splitFollowUps(asked: string): TransformStream<Uint8Array, Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = "";
  let split = false;
  return new TransformStream({
    transform(chunk, out) {
      buffer += decoder.decode(chunk, { stream: true });
      if (split) return;
      const match = DELIMITER.exec(buffer);
      let ready: string;
      if (match) {
        split = true;
        ready = buffer.slice(0, match.index);
        buffer = buffer.slice(match.index + match[0].length);
      } else {
        const hold = MAYBE_DELIMITER.exec(buffer)?.index ?? buffer.length;
        ready = buffer.slice(0, hold);
        buffer = buffer.slice(hold);
      }
      if (ready) out.enqueue(encoder.encode(ready));
    },
    flush(out) {
      buffer += decoder.decode();
      if (!split) {
        const rest = buffer.replace(BARE_DELIMITER, "");
        if (rest) out.enqueue(encoder.encode(rest));
        return;
      }
      const questions = cleanFollowUps(buffer, asked);
      if (questions.length) out.enqueue(encoder.encode(FOLLOW_SEP + questions.join("\n")));
    },
  });
}

export function parseFollowUps(text: string): { answer: string; followUps: string[] } {
  const at = text.indexOf(FOLLOW_SEP);
  if (at < 0) return { answer: text, followUps: [] };
  return { answer: text.slice(0, at), followUps: text.slice(at + 1).split("\n").filter(Boolean) };
}
