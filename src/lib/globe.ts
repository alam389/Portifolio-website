import { Vector3 } from "three";

const DEG = Math.PI / 180;

export function toVec3(lat: number, lng: number, radius = 1, out = new Vector3()) {
  const phi = lat * DEG;
  const theta = lng * DEG;
  return out.set(
    radius * Math.cos(phi) * Math.sin(theta),
    radius * Math.sin(phi),
    radius * Math.cos(phi) * Math.cos(theta),
  );
}

export function slerp(a: Vector3, b: Vector3, t: number, out = new Vector3()) {
  const angle = a.angleTo(b);
  if (angle < 1e-6) return out.copy(a);
  const s = Math.sin(angle);
  const wa = Math.sin((1 - t) * angle) / s;
  const wb = Math.sin(t * angle) / s;
  return out.set(
    a.x * wa + b.x * wb,
    a.y * wa + b.y * wb,
    a.z * wa + b.z * wb,
  );
}

export const EARTH_RADIUS_M = 6_371_000;

export type Bounds = { west: number; south: number; east: number; north: number };
export type Region = Bounds & { id: string; stops: string[] };
export type GlobeManifest = {
  regions: Region[];
  stopElevation: Record<string, number>;
};
