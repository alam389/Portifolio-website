import type { Bounds } from "./globe";

const DEG = Math.PI / 180;

export const WIDE = 3.4;
const CLOSE = 1.2;
const MAX_TILT = 0.95;
const INTRO_TURN = 50;

export type Place = { lat: number; lng: number };

export type CameraTarget = {
  lat: number;
  lng: number;
  distance: number;
  closeness: number;
  tilt: number;
};

export class FlightPath {
  private readonly stops: readonly Place[];
  private readonly hops: number[];

  constructor(stops: readonly Place[]) {
    this.stops = stops;
    this.hops = stops.slice(1).map((b, i) => angularDistance(stops[i], b) * DEG);
  }

  camera(progress: number): CameraTarget {
    const { stops } = this;
    const last = stops.length - 1;
    if (last < 0) return { lat: 0, lng: 0, distance: WIDE, closeness: 0, tilt: 0 };
    const p = clamp(progress, -1, last);
    let lat: number;
    let lng: number;
    let distance: number;

    if (p < 0) {
      const e = hopEase(p + 1, 0.1);
      lat = stops[0].lat;
      lng = stops[0].lng + INTRO_TURN * (1 - e);
      distance = WIDE + (CLOSE - WIDE) * e;
    } else {
      const i = Math.min(Math.floor(p), Math.max(last - 1, 0));
      const e = last === 0 ? 0 : hopEase(p - i);
      const a = stops[i];
      const b = stops[Math.min(i + 1, last)];
      lat = a.lat + (b.lat - a.lat) * e;
      lng = a.lng + wrapLng(b.lng - a.lng) * e;
      const angle = this.hops[i] ?? 0;
      distance = CLOSE + Math.sin(Math.PI * e) * Math.min(2.2, angle * 1.6);
    }

    const closeness = clamp((WIDE - distance) / (WIDE - CLOSE), 0, 1);
    return { lat, lng: wrapLng(lng), distance, closeness, tilt: MAX_TILT * closeness };
  }

  activeStop(progress: number) {
    if (progress < -0.5 || this.stops.length === 0) return -1;
    return clamp(Math.round(progress), 0, this.stops.length - 1);
  }

  arcDrawn(hop: number, progress: number) {
    return hopEase(clamp(progress - hop, 0, 1));
  }
}

export function pagingDuration(from: number, to: number) {
  const hops = Math.abs(to - Math.max(from, 0));
  return Math.min(3, 1 + 0.25 * hops);
}

const PATCH_LOAD_DEG = 30;

export type PatchRegion = Bounds & { id: string };

export type Patches<R extends PatchRegion> = {
  fades: Map<string, number>;
  near: string[];
  hole: { region: R; fade: number } | null;
};

export function regionPatches<R extends PatchRegion>(
  regions: readonly R[],
  ready: ReadonlySet<string>,
  view: Place & { closeness: number },
): Patches<R> {
  const fades = new Map<string, number>();
  const near: string[] = [];
  let hole: Patches<R>["hole"] = null;
  for (const region of regions) {
    const center = {
      lat: (region.south + region.north) / 2,
      lng: (region.west + region.east) / 2,
    };
    if (angularDistance(view, center) < PATCH_LOAD_DEG) near.push(region.id);
    const m = 2;
    const dx = Math.max(region.west + m - view.lng, 0, view.lng - (region.east - m));
    const dy = Math.max(region.south + m - view.lat, 0, view.lat - (region.north - m));
    const inside = 1 - smoothstep(0, 3, Math.hypot(dx, dy));
    const fade = ready.has(region.id) ? inside * smoothstep(0.55, 0.9, view.closeness) : 0;
    fades.set(region.id, fade);
    if (fade > (hole?.fade ?? 0)) hole = { region, fade };
  }
  return { fades, near, hole };
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

const wrapLng = (lng: number) => (((lng % 360) + 540) % 360) - 180;

function smoothstep(e0: number, e1: number, x: number) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function hopEase(t: number, hold = 0.2) {
  const x = clamp((t - hold) / (1 - 2 * hold), 0, 1);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

function angularDistance(a: Place, b: Place) {
  const cos =
    Math.sin(a.lat * DEG) * Math.sin(b.lat * DEG) +
    Math.cos(a.lat * DEG) * Math.cos(b.lat * DEG) * Math.cos((b.lng - a.lng) * DEG);
  return Math.acos(clamp(cos, -1, 1)) / DEG;
}
