"use client";

import { useEffect, useRef } from "react";

const EDITABLE = "input, textarea, select, [contenteditable]";

export function useStepKeys(onStep: (dir: 1 | -1) => void) {
  const latest = useRef(onStep);
  useEffect(() => {
    latest.current = onStep;
  });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target instanceof Element && e.target.closest(EDITABLE)) return;
      const dir =
        e.key === "ArrowDown" || e.key === "PageDown" ? 1
        : e.key === "ArrowUp" || e.key === "PageUp" ? -1
        : 0;
      if (!dir) return;
      e.preventDefault();
      latest.current(dir);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
