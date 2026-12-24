"use client";

import { MessageCircle } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { ASSISTANT_DISMISS_EVENT, ASSISTANT_OPEN_EVENT, ASSISTANT_SUMMON_EVENT } from "@/components/pet/events";
import { usePetPreference } from "@/components/pet/preferences";
import { startersFor } from "@/lib/assistant/starters";
import ChatPanel from "./ChatPanel";
import PetBubble from "./PetBubble";
import { useAssistantChat, type AssistantChatState } from "./useAssistantChat";

export default function AssistantChat({
  greeting,
  starters,
  pageStarters,
  privacyNote,
}: {
  greeting: string;
  starters: string[];
  pageStarters: Record<string, string[]>;
  privacyNote: string;
}) {
  const [open, setOpen] = useState(false);
  const chat = useAssistantChat();
  const path = usePathname();
  const pet = usePetPreference();
  const input = useRef<HTMLTextAreaElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const launcher = useRef<HTMLButtonElement>(null);

  function show() {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    flushSync(() => setOpen(true));
    input.current?.focus();
    dispatchEvent(new Event(ASSISTANT_SUMMON_EVENT));
  }
  function hide() {
    dispatchEvent(new Event(ASSISTANT_DISMISS_EVENT));
    flushSync(() => setOpen(false));
    if (opener.current?.isConnected) opener.current.focus();
    else launcher.current?.focus();
  }

  const showRef = useRef(show);
  useEffect(() => {
    showRef.current = show;
  });
  useEffect(() => {
    const onOpen = () => showRef.current();
    addEventListener(ASSISTANT_OPEN_EVENT, onOpen);
    return () => removeEventListener(ASSISTANT_OPEN_EVENT, onOpen);
  }, []);
  function onNavigate() {
    if (!window.matchMedia("(min-width: 48rem)").matches) hide();
  }

  if (!open) {
    if (pet.enabled) return null;
    return (
      <button
        ref={launcher}
        type="button"
        onClick={show}
        aria-haspopup="dialog"
        className="fixed right-4 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-30 flex items-center gap-2 rounded-full border border-foreground/10 bg-surface/90 p-3 text-sm text-foreground/80 shadow-lg shadow-black/40 backdrop-blur-md transition-colors hover:border-foreground/30 hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground/40 light:shadow-black/10 md:right-6 md:bottom-6 md:px-4 md:py-2.5"
      >
        <MessageCircle size={18} strokeWidth={1.75} aria-hidden />
        <span className="sr-only md:not-sr-only">Ask me</span>
      </button>
    );
  }

  const suggestions = suggest(chat, path, startersFor(path, pageStarters, starters));
  const shared = { chat, suggestions, privacyNote, inputRef: input, onClose: hide, onNavigate };
  return pet.enabled ? (
    <PetBubble {...shared} species={pet.species} />
  ) : (
    <ChatPanel {...shared} greeting={greeting} />
  );
}

function suggest({ messages, pending }: AssistantChatState, path: string, starters: string[]): string[] {
  if (pending) return [];
  const last = messages.at(-1);
  if (last?.error) return [];
  if (last?.followUps?.length && last.page === path) return last.followUps;
  const asked = new Set(messages.filter((m) => m.role === "user").map((m) => m.content));
  return starters.filter((s) => !asked.has(s));
}
