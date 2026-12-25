import type { RacketDimension, RacketPart } from "@/data";

export type Side = "front" | "back" | "side";
export type Vec3 = [number, number, number];
export type Bounds3 = { min: Vec3; max: Vec3 };
export type Shot = { target: Vec3; distance: number; direction: Vec3 };

export const FOV = 24;
const MARGIN = 1.08;
const LYING_ASPECT = 1.6;

export const liesDown = (aspect: number) => aspect > LYING_ASPECT;

const SIDES: Record<Side, Vec3> = {
  front: [0, 0, 1],
  back: [0, 0, -1],
  side: [1, 0, 0],
};

const PARTS: Record<RacketPart["id"], Vec3> = {
  frame: [-0.45, 0.1, 1],
  strings: [0, 0, 1],
  shaft: [-1, 0, 0.35],
  cone: [-0.5, 0.15, 1],
  grip: [0.5, -0.25, 1],
};

export const START: Vec3 = [-0.5, 0.08, 1];
export const sideDirection = (side: Side) => SIDES[side];
export const partDirection = (part: RacketPart["id"]) => PARTS[part];

export function frameShot(box: Bounds3, direction: Vec3, aspect: number): Shot {
  const size = box.max.map((v, i) => v - box.min[i]);
  const target = box.max.map((v, i) => (v + box.min[i]) / 2) as Vec3;
  const length = Math.hypot(...direction);
  const [x, y, z] = direction.map((v) => v / length);
  const flat = Math.hypot(x, z) || 1;
  const width = (size[0] * Math.abs(z) + size[2] * Math.abs(x)) / flat;
  const depth = (size[0] * Math.abs(x) + size[2] * Math.abs(z)) / flat;
  const height = size[1] * flat + depth * Math.abs(y);
  const half = Math.tan((FOV * Math.PI) / 360);
  const [across, up] = liesDown(aspect) ? [height, width] : [width, height];
  const distance = (MARGIN * Math.max(up, across / aspect)) / (2 * half) + depth / 2;
  return { target, distance, direction: [x, y, z] };
}

const SHOWROOM_HEIGHT = 0.73;
const SHOWROOM_MIDDLE = 0.3375;
const MAX_SPACING = 0.25;

export const SHOWROOM_WIDTH_RATIO = (4 * MAX_SPACING) / SHOWROOM_HEIGHT;

export function showroomShot(): Shot {
  const distance = SHOWROOM_HEIGHT / (2 * Math.tan((FOV * Math.PI) / 360));
  return { target: [0, SHOWROOM_MIDDLE, 0], distance, direction: [0, 0, 1] };
}

export const showroomSpacing = (aspect: number) =>
  Math.min(MAX_SPACING, (SHOWROOM_HEIGHT * aspect) / 4);

export function withDimensions(box: Bounds3, dimensions: RacketDimension[], lying = false): Bounds3 {
  const beside = lying ? LABEL_ROOM : 0;
  const beyond = lying ? LYING_LABEL_ROOM : LABEL_ROOM;
  const xs = dimensions.flatMap((d) => [d.from[0], d.to[0]]).map((mm) => mm / 1000);
  const ys = dimensions.flatMap((d) => [d.from[1], d.to[1]]).map((mm) => mm / 1000);
  return {
    min: [Math.min(box.min[0], ...xs) - beside, Math.min(box.min[1], ...ys), box.min[2]],
    max: [Math.max(box.max[0], ...xs) + beside, Math.max(box.max[1], ...ys) + beyond, box.max[2]],
  };
}

const SHORT_MM = 20;
const LABEL_ROOM = 0.045;
const LYING_LABEL_ROOM = 0.13;

export function labelOffset({ from, to }: RacketDimension, lying = false): string {
  if (lying) {
    if (Math.abs(to[0] - from[0]) >= SHORT_MM) return "translate(calc(-100% - 10px), -50%)";
    return from[0] < -SHORT_MM ? "translate(-50%, 8px)" : "translate(-50%, calc(-100% - 8px))";
  }
  if (Math.abs(to[0] - from[0]) >= SHORT_MM) return "translate(-50%, calc(-100% - 6px))";
  return from[0] < -SHORT_MM ? "translate(calc(-100% - 8px), -50%)" : "translate(8px, -50%)";
}

export function dragTurn(dx: number, dy: number, height: number, touch: boolean) {
  const perPixel = (2 * Math.PI) / height;
  return touch ? { left: dx * perPixel, up: 0 } : { left: -dy * perPixel, up: dx * perPixel };
}

const TICK = 5;

export function dimensionLines(dimensions: RacketDimension[]): number[] {
  return dimensions.flatMap(({ from, to }) => {
    const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
    const length = Math.hypot(dx, dy) || 1;
    const [nx, ny] = [(-dy / length) * TICK, (dx / length) * TICK];
    const tick = ([x, y]: [number, number]) => [x - nx, y - ny, 0, x + nx, y + ny, 0];
    return [...from, 0, ...to, 0, ...tick(from), ...tick(to)].map((mm) => mm / 1000);
  });
}
