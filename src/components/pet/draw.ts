import type { Frame, Palette } from "./sprites";

export function drawFrame(
  ctx: CanvasRenderingContext2D,
  frame: Frame,
  palette: Palette,
  flip = false,
) {
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  frame.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === ".") continue;
      ctx.fillStyle = palette[ch];
      ctx.fillRect(flip ? row.length - 1 - x : x, y, 1, 1);
    }
  });
}

export function crispScale(scale: number, dpr: number) {
  return Math.max(1, Math.round(scale * dpr)) / dpr;
}
