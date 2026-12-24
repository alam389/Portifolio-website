export interface Surface {
  el: Element | null;
  left: number;
  right: number;
  top: number;
}

export interface World {
  readonly floor: Surface;
  surfaces(): Surface[];
}

export const GRAVITY = 2000;
const MAX_FALL = 1400;

export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);

export function fall(y: number, vy: number, dt: number) {
  const next = Math.min(vy + GRAVITY * dt, MAX_FALL);
  return { y: y + ((vy + next) / 2) * dt, vy: next };
}

export function landing(surfaces: Surface[], floor: Surface, prev: number, y: number, cx: number, minTop: number) {
  for (const o of surfaces) {
    if (prev <= o.top + 2 && y >= o.top && cx >= o.left && cx <= o.right && o.top > minTop) return o;
  }
  return y >= floor.top ? floor : null;
}
