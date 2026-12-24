"use client";

import { ASSISTANT_OPEN_EVENT } from "@/components/pet/events";

export default function AskAssistantButton() {
  return (
    <button
      type="button"
      onClick={() => dispatchEvent(new Event(ASSISTANT_OPEN_EVENT))}
      className="font-medium underline-offset-4 hover:underline"
    >
      Ask my assistant <span aria-hidden className="text-muted">→</span>
    </button>
  );
}
