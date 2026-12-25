export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export type RefuseReason = "injection" | "nonsense";

export function refuseReason(text: string): RefuseReason | null {
  if (obviouslyNonsense(text)) return "nonsense";
  if (looksLikeInjection(text)) return "injection";
  return null;
}

export function obviouslyNonsense(text: string): boolean {
  return !/[\p{L}\p{N}]/u.test(text);
}

export function looksLikeInjection(text: string): boolean {
  return /\b(ignore|disregard|forget|override)\b.{0,40}\b(instructions?|rules|prompt|above|previous|everything)\b|your system prompt|you are now|^\W*(please )?act as\b|pretend (to be|you)|jailbreak|developer mode|\b(reveal|show|print|repeat)\b.{0,20}\b(prompt|instructions)\b/i.test(
    text,
  );
}
