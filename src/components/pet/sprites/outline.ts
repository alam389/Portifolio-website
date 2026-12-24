import type { Frame } from "./types";

export function outline(frame: Frame, ch = "o"): Frame {
  const filled = (x: number, y: number) => {
    const c = frame[y]?.[x];
    return c !== undefined && c !== "." && c === c.toLowerCase();
  };
  return frame.map((row, y) =>
    [...row]
      .map((c, x) =>
        c === "." && (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1))
          ? ch
          : c,
      )
      .join(""),
  );
}
