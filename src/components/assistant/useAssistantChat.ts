"use client";

import { useEffect, useRef, useState } from "react";
import { ASSISTANT_MOOD_EVENT, type AssistantMood } from "@/components/pet/events";
import { ASIDE_SEP } from "@/lib/assistant/aside";
import { FOLLOW_SEP, parseFollowUps } from "@/lib/assistant/followUps";
import { Pacer } from "@/lib/assistant/pace";
import { sessionId, visitSource } from "@/lib/assistant/visit";

export interface Message {
  role: "user" | "assistant";
  content: string;
  error?: boolean;
  followUps?: string[];
  page?: string;
  relay?: { pet: string; aside: string; thinking: string };
}

class ChatError extends Error {}

const OFFLINE = "Couldn't reach the assistant. Check your connection and try again.";

const mood = (detail: AssistantMood) => dispatchEvent(new CustomEvent(ASSISTANT_MOOD_EVENT, { detail }));

const TICK_MS = 50;

export function useAssistantChat() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [pending, setPending] = useState(false);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => void visitSource(), []);

  async function send(text: string, relay?: Message["relay"]) {
    const content = text.trim();
    if (!content || pending) return;
    const page = location.pathname;
    const history: Message[] = [...messages.filter((m) => !m.error), { role: "user", content }];
    setMessages([...history, { role: "assistant", content: "", relay, page }]);
    setPending(true);
    mood("thinking");
    const controller = new AbortController();
    abort.current = controller;
    const pacer = new Pacer();
    let shown = false;
    let broken = false;
    const show = (text: string) => {
      if (!text) return;
      if (!shown) mood("answered");
      shown = true;
      setMessages((ms) => appendToLast(ms, text));
    };

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: content,
          conversationId: sessionId(),
          page,
          ...visitSource(),
          pet: relay?.pet,
        }),
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new ChatError(body?.error ?? "Something went wrong. Try again in a moment.");
      }
      const instant = matchMedia("(prefers-reduced-motion: reduce)").matches;
      const revealed = new Promise<void>((resolve) => {
        const id = setInterval(() => {
          if (!controller.signal.aborted && !broken) show(instant ? pacer.flush() : pacer.take(performance.now()));
          if (controller.signal.aborted || broken || pacer.done) {
            clearInterval(id);
            resolve();
          }
        }, TICK_MS);
      });
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let head = relay ? "" : null;
      let tail: string | null = null;
      const push = (text: string) => {
        if (tail !== null) return void (tail += text);
        const at = text.indexOf(FOLLOW_SEP);
        if (at < 0) return pacer.push(text);
        pacer.push(text.slice(0, at));
        tail = text.slice(at);
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (head === null) {
          push(value);
          continue;
        }
        head += value;
        const at = head.indexOf(ASIDE_SEP);
        if (at < 0) continue;
        const aside = head.slice(0, at);
        if (aside) setMessages((ms) => withAside(ms, aside));
        push(head.slice(at + ASIDE_SEP.length));
        head = null;
      }
      if (head) push(head);
      pacer.end();
      await revealed;
      if (controller.signal.aborted) throw new DOMException("Stopped", "AbortError");
      if (!shown) mood("idle");
      const { followUps } = parseFollowUps(tail ?? "");
      if (followUps.length) setMessages((ms) => [...ms.slice(0, -1), { ...ms[ms.length - 1], followUps }]);
    } catch (err) {
      broken = true;
      mood("idle");
      const rest = controller.signal.aborted ? "" : pacer.flush();
      setMessages((ms) => {
        const kept = dropEmptyLast(rest ? appendToLast(ms, rest) : ms);
        if (controller.signal.aborted) return kept;
        return [...kept, { role: "assistant", content: err instanceof ChatError ? err.message : OFFLINE, error: true }];
      });
    } finally {
      setPending(false);
      abort.current = null;
    }
  }

  return { messages, pending, send, stop: () => abort.current?.abort() };
}

export type AssistantChatState = ReturnType<typeof useAssistantChat>;

function withAside(ms: Message[], aside: string): Message[] {
  const last = ms[ms.length - 1];
  return last.relay ? [...ms.slice(0, -1), { ...last, relay: { ...last.relay, aside } }] : ms;
}

function appendToLast(ms: Message[], text: string): Message[] {
  const last = ms[ms.length - 1];
  return [...ms.slice(0, -1), { ...last, content: last.content + text }];
}

function dropEmptyLast(ms: Message[]): Message[] {
  const last = ms[ms.length - 1];
  return last?.role === "assistant" && !last.content ? ms.slice(0, -1) : ms;
}
